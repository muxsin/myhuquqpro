import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import express from 'express';
import pg from 'pg';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import type { AppEnv } from '../src/app.js';
import { createGoogleVerifier } from '../src/core/auth/google.js';
import { hashPassword } from '../src/core/auth/password.js';
import {
  ACCESS_TOKEN_TTL_MINUTES_DEFAULT,
  DEFAULT_APP_URL,
  DEFAULT_MAIL_FROM,
  DEV_JWT_ACCESS_SECRET,
  JSON_BODY_LIMIT,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PRO_CODE_MAX_DAYS,
  PRO_CODE_MAX_USES,
  REFRESH_TOKEN_TTL_DAYS_DEFAULT,
  SHUTDOWN_TIMEOUT_MS,
  SMTP_DEFAULT_PORT,
  YOUTUBE_ID_RE,
} from '../src/core/config/constants.js';
import { createDb } from '../src/core/db/client.js';
import { PG_ERROR, isPgError } from '../src/core/db/errors.js';
import { users } from '../src/core/db/schema/accounts.js';
import { attemptItems, duels } from '../src/core/db/schema/activity.js';
import { questions, topics, videos } from '../src/core/db/schema/content.js';
import { proEvents } from '../src/core/db/schema/pro.js';
import { withTx } from '../src/core/db/tx.js';
import { i18nTextSchema } from '../src/core/db/types.js';
import { createShutdown } from '../src/core/http/graceful-shutdown.js';
import type { Closer } from '../src/core/http/graceful-shutdown.js';
import { createLogger } from '../src/core/logger/logger.js';
import { createMailer, createMemoryMailTransport } from '../src/core/mail/mailer.js';
import { createSocketServer } from '../src/core/realtime/socket-server.js';
import { createRevalidator } from '../src/core/revalidate/revalidate.js';
import { duelSlugParamsSchema } from '../src/modules/duels/duels.schema.js';
import { attachLiveDuelGateway } from '../src/modules/duels/live/live.gateway.js';
import type { LiveDuelGateway } from '../src/modules/duels/live/live.gateway.js';
import { createLiveDuelService } from '../src/modules/duels/live/live.service.js';
import { createMemoryLiveStateStore } from '../src/modules/duels/live/live.state.js';
import { createLiveTimers } from '../src/modules/duels/live/live.timers.js';
import { createProService } from '../src/modules/pro/pro.service.js';
import { createRewardsService } from '../src/modules/progress/rewards.service.js';
import { seedContent } from '../seed/seed-content.js';
import { seedDev } from '../seed/seed-dev.js';
import {
  ADMIN_DB,
  LOCAL_PG_HOST,
  LOCAL_PG_PORT,
  LOCAL_PG_URL,
  MIGRATIONS_DIR,
  PG_IMAGE,
  isTcpReachable,
  resolvePgTarget,
  withDatabase,
} from '../tests/setup/postgres.js';

const E2E_DB_NAME = 'mhp_e2e';
const E2E_API_HOST = '127.0.0.1';
const E2E_API_PORT = 4000;
const E2E_RATE_LIMIT_PER_MINUTE = 10_000;
const E2E_TRUST_PROXY = z.coerce
  .number()
  .int()
  .min(0)
  .max(1)
  .catch(0)
  .parse(process.env['E2E_TRUST_PROXY'] ?? 0);
const DROP_DB_ATTEMPTS = 10;
const DROP_DB_RETRY_MS = 100;
const E2E_MS_PER_DAY = 24 * 60 * 60 * 1000;

const grantProBodySchema = z.object({
  email: z.email().trim().toLowerCase(),
  days: z.number().int().min(-3650).max(3650),
});

const createUserBodySchema = z.object({
  email: z.email().trim().toLowerCase(),
  password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
  name: z.string().trim().min(2).max(60),
  role: z.enum(['user', 'admin']).default('user'),
});

const createProCodeBodySchema = z.object({
  durationDays: z.number().int().min(1).max(PRO_CODE_MAX_DAYS).optional(),
  maxUses: z.number().int().min(1).max(PRO_CODE_MAX_USES).optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

const grantCoinsBodySchema = z.object({
  email: z.email().trim().toLowerCase(),
  coins: z.number().int().min(0).max(1_000_000),
});

const setNameBodySchema = z.object({
  email: z.email().trim().toLowerCase(),
  name: z.string().max(60),
});

const seedVideoBodySchema = z.object({
  title: i18nTextSchema,
  topicId: z.string().trim().min(1).max(64).nullable().optional(),
  youtubeId: z.string().regex(YOUTUBE_ID_RE),
  position: z.number().int().nonnegative().optional(),
});

const attemptIdParamSchema = z.uuid();
const clientIpSchema = z.ipv4();

function nonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

function extractResetToken(text: string): string | null {
  const match = /[?&]token=([A-Za-z0-9_-]+)/.exec(text);
  return match?.[1] ?? null;
}

async function dropDatabase(
  admin: Pick<pg.Client, 'query' | 'escapeIdentifier'>,
  name: string,
): Promise<void> {
  const statement = `drop database if exists ${admin.escapeIdentifier(name)}`;
  for (let attempt = 1; ; attempt += 1) {
    try {
      await admin.query(statement);
      return;
    } catch (error) {
      if (attempt >= DROP_DB_ATTEMPTS || !isPgError(error, PG_ERROR.objectInUse)) throw error;
    }
    await sleep(DROP_DB_RETRY_MS * attempt);
  }
}

async function prepareE2eDatabase(): Promise<{
  dbUrl: string;
  container?: StartedPostgreSqlContainer | undefined;
}> {
  const envUrl = nonEmpty(process.env['TEST_DATABASE_URL']);
  const baseUrl =
    envUrl ?? ((await isTcpReachable(LOCAL_PG_HOST, LOCAL_PG_PORT)) ? LOCAL_PG_URL : undefined);

  let dbUrl: string;
  let container: StartedPostgreSqlContainer | undefined;

  if (baseUrl) {
    const adminUrl = withDatabase(baseUrl, ADMIN_DB);
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    try {
      await admin.query(
        'select pg_terminate_backend(pid) from pg_stat_activity where datname = $1 and pid <> pg_backend_pid()',
        [E2E_DB_NAME],
      );
      await dropDatabase(admin, E2E_DB_NAME);
      await admin.query(`create database ${admin.escapeIdentifier(E2E_DB_NAME)}`);
    } finally {
      await admin.end();
    }
    dbUrl = withDatabase(baseUrl, E2E_DB_NAME);
  } else {
    const target = await resolvePgTarget();
    if (target?.kind !== 'testcontainers') {
      throw new Error('No Postgres runtime available for E2E server');
    }
    container = await new PostgreSqlContainer(PG_IMAGE).withDatabase(E2E_DB_NAME).start();
    dbUrl = container.getConnectionUri();
  }

  const migrationPool = new pg.Pool({ connectionString: dbUrl, max: 1 });
  try {
    await migrate(drizzle(migrationPool), { migrationsFolder: MIGRATIONS_DIR });
  } finally {
    await migrationPool.end();
  }

  return { dbUrl, container };
}

async function start(): Promise<void> {
  if (process.env['NODE_ENV'] === 'production') {
    throw new Error('e2e-server cannot run in production');
  }

  const logger = createLogger({ level: 'warn', pretty: false });
  const { dbUrl, container } = await prepareE2eDatabase();
  const database = createDb({ url: dbUrl, logger });

  await seedContent(database.db);
  const rawOwnerPassword = process.env['OWNER_PASSWORD'];
  await seedDev(database.db, {
    nodeEnv: 'test',
    ownerEmail: nonEmpty(process.env['OWNER_EMAIL']),
    ownerPassword: rawOwnerPassword && rawOwnerPassword.length > 0 ? rawOwnerPassword : undefined,
  });

  const env: AppEnv = {
    NODE_ENV: 'test',
    TRUST_PROXY: E2E_TRUST_PROXY,
    RATE_LIMIT_PER_MINUTE: E2E_RATE_LIMIT_PER_MINUTE,
    JWT_ACCESS_SECRET: nonEmpty(process.env['JWT_ACCESS_SECRET']) ?? DEV_JWT_ACCESS_SECRET,
    ACCESS_TOKEN_TTL_MINUTES: ACCESS_TOKEN_TTL_MINUTES_DEFAULT,
    REFRESH_TOKEN_TTL_DAYS: REFRESH_TOKEN_TTL_DAYS_DEFAULT,
    COOKIE_SECURE: false,
    GOOGLE_CLIENT_ID: nonEmpty(process.env['GOOGLE_CLIENT_ID']),
    APP_URL: (nonEmpty(process.env['APP_URL']) ?? DEFAULT_APP_URL).replace(/\/+$/, ''),
    REVALIDATE_URL: nonEmpty(process.env['REVALIDATE_URL']),
    REVALIDATE_SECRET: nonEmpty(process.env['REVALIDATE_SECRET']),
    SMTP_HOST: undefined,
    SMTP_PORT: SMTP_DEFAULT_PORT,
    SMTP_USER: undefined,
    SMTP_PASSWORD: undefined,
    MAIL_FROM: DEFAULT_MAIL_FROM,
  };

  const mailTransport = createMemoryMailTransport();
  const mailer = createMailer({ env, logger, transport: mailTransport });
  const googleVerifier = createGoogleVerifier({ clientId: env.GOOGLE_CLIENT_ID });
  const revalidator = createRevalidator({
    url: env.REVALIDATE_URL,
    secret: env.REVALIDATE_SECRET,
    logger,
  });
  const proService = createProService({ db: database.db });
  const rewardsHook = createRewardsService({ redis: null, logger });
  const liveStateStore = createMemoryLiveStateStore();
  const liveTimers = createLiveTimers({
    onError: (error, duelId, key) => {
      logger.error({ err: error, duelId, timerKey: key }, 'e2e live duel timer failed');
    },
  });
  const liveService = createLiveDuelService({
    db: database.db,
    liveStateStore,
    rewardsHook,
    logger,
  });

  const liveGatewayRef: { current?: LiveDuelGateway } = {};
  const innerApp = createApp({
    env,
    logger,
    redis: null,
    db: database,
    mailer,
    googleVerifier,
    revalidator,
    liveStateStore,
    onLiveDuelCreated: (state) => {
      liveGatewayRef.current?.onDuelCreated(state);
    },
    onLiveSeatJoined: async (state) => {
      await liveGatewayRef.current?.onSeatJoined(state);
    },
    onLiveDuelExpired: async (duelId, userIds) => {
      await liveGatewayRef.current?.onDuelExpired(duelId, userIds);
    },
  });

  const outerApp = express();
  outerApp.disable('x-powered-by');

  outerApp.use((req, _res, next) => {
    const clientIp = clientIpSchema.safeParse(req.headers['x-e2e-client-ip']);
    if (clientIp.success) {
      Object.defineProperty(req, 'ip', { value: clientIp.data, configurable: true });
    }
    next();
  });

  outerApp.get('/__e2e/health', (_req, res) => {
    res.set('Cache-Control', 'no-store').status(200).json({ ok: true });
  });

  outerApp.get('/__e2e/last-mail', (req, res) => {
    res.set('Cache-Control', 'no-store');
    const rawEmail = typeof req.query['email'] === 'string' ? req.query['email'].trim() : '';
    const targetEmail = rawEmail.toLowerCase();
    const matched = targetEmail
      ? [...mailTransport.sent].reverse().find((item) => item.to.toLowerCase() === targetEmail)
      : mailTransport.sent.at(-1);

    if (!matched) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'No mail found' } });
      return;
    }

    res.status(200).json({
      to: matched.to,
      subject: matched.subject,
      text: matched.text,
      html: matched.html,
      resetToken: extractResetToken(matched.text) ?? extractResetToken(matched.html),
    });
  });

  outerApp.post(
    '/__e2e/create-user',
    express.json({ limit: JSON_BODY_LIMIT }),
    async (req, res, next) => {
      try {
        res.set('Cache-Control', 'no-store');
        const parsed = createUserBodySchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(422).json({
            error: { code: 'VALIDATION_ERROR', message: 'Invalid create-user payload' },
          });
          return;
        }

        const passwordHash = await hashPassword(parsed.data.password);
        const [inserted] = await database.db
          .insert(users)
          .values({
            email: parsed.data.email,
            passwordHash,
            name: parsed.data.name,
            role: parsed.data.role,
          })
          .returning({
            id: users.id,
            email: users.email,
            name: users.name,
          });

        res.status(201).json(inserted);
      } catch (error) {
        if (isPgError(error, PG_ERROR.uniqueViolation, 'users_email_key')) {
          res.status(409).json({ error: { code: 'CONFLICT', message: 'Email already exists' } });
          return;
        }
        next(error);
      }
    },
  );

  outerApp.post(
    '/__e2e/grant-pro',
    express.json({ limit: JSON_BODY_LIMIT }),
    async (req, res, next) => {
      try {
        res.set('Cache-Control', 'no-store');
        const parsed = grantProBodySchema.safeParse(req.body);
        if (!parsed.success) {
          res
            .status(422)
            .json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid grant-pro payload' } });
          return;
        }

        const now = new Date();
        const proUntil =
          parsed.data.days === 0
            ? null
            : new Date(now.getTime() + parsed.data.days * E2E_MS_PER_DAY);

        const updated = await withTx(database.db, async (tx) => {
          const [row] = await tx
            .update(users)
            .set({ proUntil })
            .where(and(eq(users.email, parsed.data.email), isNull(users.deletedAt)))
            .returning({ id: users.id, email: users.email, proUntil: users.proUntil });

          if (!row) return undefined;

          await tx.insert(proEvents).values({
            userId: row.id,
            source: 'admin',
            days: parsed.data.days,
            proUntilAfter: proUntil ?? now,
          });

          return row;
        });

        if (!updated) {
          res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
          return;
        }

        res.status(200).json({
          id: updated.id,
          email: updated.email,
          proUntil: updated.proUntil ? updated.proUntil.toISOString() : null,
        });
      } catch (error) {
        next(error);
      }
    },
  );

  outerApp.post(
    '/__e2e/create-pro-code',
    express.json({ limit: JSON_BODY_LIMIT }),
    async (req, res, next) => {
      try {
        res.set('Cache-Control', 'no-store');
        const parsed = createProCodeBodySchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          res.status(422).json({
            error: { code: 'VALIDATION_ERROR', message: 'Invalid create-pro-code payload' },
          });
          return;
        }

        const created = await proService.createCode(parsed.data);
        res.status(200).json({
          code: created.code,
          id: created.id,
          codeHint: created.codeHint,
          durationDays: created.durationDays,
          maxUses: created.maxUses,
        });
      } catch (error) {
        next(error);
      }
    },
  );

  outerApp.post(
    '/__e2e/grant-coins',
    express.json({ limit: JSON_BODY_LIMIT }),
    async (req, res, next) => {
      try {
        res.set('Cache-Control', 'no-store');
        const parsed = grantCoinsBodySchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(422).json({
            error: { code: 'VALIDATION_ERROR', message: 'Invalid grant-coins payload' },
          });
          return;
        }

        const [updated] = await database.db
          .update(users)
          .set({ coins: parsed.data.coins })
          .where(and(eq(users.email, parsed.data.email), isNull(users.deletedAt)))
          .returning({ id: users.id, email: users.email, coins: users.coins });

        if (!updated) {
          res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
          return;
        }

        res.status(200).json(updated);
      } catch (error) {
        next(error);
      }
    },
  );

  outerApp.post(
    '/__e2e/set-name',
    express.json({ limit: JSON_BODY_LIMIT }),
    async (req, res, next) => {
      try {
        res.set('Cache-Control', 'no-store');
        const parsed = setNameBodySchema.safeParse(req.body);
        if (!parsed.success) {
          res
            .status(422)
            .json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid set-name payload' } });
          return;
        }

        const [updated] = await database.db
          .update(users)
          .set({ name: parsed.data.name })
          .where(and(eq(users.email, parsed.data.email), isNull(users.deletedAt)))
          .returning({ id: users.id, email: users.email, name: users.name });

        if (!updated) {
          res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
          return;
        }

        res.status(200).json(updated);
      } catch (error) {
        next(error);
      }
    },
  );

  outerApp.get('/__e2e/attempt-answers/:attemptId', async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      const parsedId = attemptIdParamSchema.safeParse(req.params.attemptId);
      if (!parsedId.success) {
        res.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid attemptId' } });
        return;
      }

      const rows = await database.db
        .select({
          position: attemptItems.position,
          optionOrder: attemptItems.optionOrder,
          type: questions.type,
          correctIndex: questions.correctIndex,
          acceptedAnswers: questions.acceptedAnswers,
        })
        .from(attemptItems)
        .innerJoin(questions, eq(attemptItems.questionId, questions.id))
        .where(eq(attemptItems.attemptId, parsedId.data))
        .orderBy(asc(attemptItems.position));

      if (rows.length === 0) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Attempt items not found' } });
        return;
      }

      const items = rows.map((row) => {
        const uiCorrectIndex =
          row.type === 'mcq' && row.correctIndex !== null
            ? row.optionOrder
              ? row.optionOrder.indexOf(row.correctIndex)
              : row.correctIndex
            : null;
        return {
          position: row.position,
          type: row.type,
          correctIndex: uiCorrectIndex,
          acceptedAnswer: row.acceptedAnswers?.[0] ?? null,
        };
      });

      res.status(200).json({ attemptId: parsedId.data, items });
    } catch (error) {
      next(error);
    }
  });

  outerApp.post(
    '/__e2e/seed-video',
    express.json({ limit: JSON_BODY_LIMIT }),
    async (req, res, next) => {
      try {
        res.set('Cache-Control', 'no-store');
        const parsed = seedVideoBodySchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(422).json({
            error: { code: 'VALIDATION_ERROR', message: 'Invalid seed-video payload' },
          });
          return;
        }

        const topicId = parsed.data.topicId ?? null;
        if (topicId !== null) {
          const [topic] = await database.db
            .select({ id: topics.id })
            .from(topics)
            .where(eq(topics.id, topicId))
            .limit(1);
          if (!topic) {
            res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Topic not found' } });
            return;
          }
        }

        const [inserted] = await database.db
          .insert(videos)
          .values({
            title: parsed.data.title,
            topicId,
            youtubeId: parsed.data.youtubeId,
            position: parsed.data.position ?? 1,
          })
          .returning({
            id: videos.id,
            title: videos.title,
            topicId: videos.topicId,
            youtubeId: videos.youtubeId,
            position: videos.position,
          });

        if (!inserted) {
          res.status(500).json({ error: { code: 'INTERNAL', message: 'Failed to insert video' } });
          return;
        }

        await revalidator.revalidateTags(['videos']);
        res.status(201).json(inserted);
      } catch (error) {
        next(error);
      }
    },
  );

  outerApp.delete('/__e2e/videos', async (_req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      await database.db.delete(videos);
      await revalidator.revalidateTags(['videos']);
      res.status(200).json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  outerApp.post('/__e2e/expire-duel/:slug', async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      const parsedSlug = duelSlugParamsSchema.safeParse(req.params);
      if (!parsedSlug.success) {
        res.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid slug' } });
        return;
      }

      const pastDate = new Date(Date.now() - 60_000);
      const [updated] = await database.db
        .update(duels)
        .set({ expiresAt: pastDate })
        .where(eq(duels.slug, parsedSlug.data.slug))
        .returning({
          id: duels.id,
          slug: duels.slug,
          status: duels.status,
          expiresAt: duels.expiresAt,
        });

      if (!updated) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Duel not found' } });
        return;
      }

      res.status(200).json({
        id: updated.id,
        slug: updated.slug,
        status: updated.status,
        expiresAt: updated.expiresAt.toISOString(),
      });
    } catch (error) {
      next(error);
    }
  });

  outerApp.use(innerApp);

  const server = createServer(outerApp);
  const socketServer = createSocketServer({
    httpServer: server,
    env,
    redis: null,
    logger,
    db: database.db,
  });
  const liveGateway = attachLiveDuelGateway({
    io: socketServer.io,
    liveService,
    liveStateStore,
    timers: liveTimers,
    logger,
    loadActiveUser: socketServer.loadActiveUser,
  });
  liveGatewayRef.current = liveGateway;
  await liveGateway.recoverOnBoot();

  server.listen(E2E_API_PORT, E2E_API_HOST, () => {
    process.stdout.write(`e2e-server listening on http://${E2E_API_HOST}:${E2E_API_PORT}\n`);
  });
  server.on('error', (error) => {
    logger.fatal({ err: error }, 'e2e api failed to start');
    process.exit(1);
  });

  const closers: Closer[] = [
    {
      name: 'live-gateway',
      close: () => {
        liveGateway.close();
        return Promise.resolve();
      },
    },
    { name: 'socket-io', close: socketServer.close },
    { name: 'postgres', close: database.close },
    {
      name: 'mailer',
      close: () => {
        mailer.close();
        return Promise.resolve();
      },
    },
  ];
  if (container) {
    closers.push({
      name: 'postgres-container',
      close: () => container.stop().then(() => undefined),
    });
  }

  const shutdown = createShutdown({
    server,
    closers,
    logger,
    timeoutMs: SHUTDOWN_TIMEOUT_MS,
    exit: (code) => process.exit(code),
  });

  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => void shutdown(signal));
  }
  process.on('unhandledRejection', (reason) => {
    logger.fatal({ err: reason }, 'unhandled rejection');
    void shutdown('unhandledRejection');
  });
  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'uncaught exception');
    void shutdown('uncaughtException');
  });
}

start().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`e2e-server failed: ${message}\n`);
  process.exit(1);
});
