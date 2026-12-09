import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { and, inArray, isNull, like } from 'drizzle-orm';
import { hashPassword } from '../src/core/auth/password.js';
import { DEFAULT_LOCALE } from '../src/core/config/constants.js';
import { parseEnv } from '../src/core/config/env.js';
import { createDb } from '../src/core/db/client.js';
import { refreshTokens, users } from '../src/core/db/schema/accounts.js';
import {
  attempts,
  certificates,
  courseProgress,
  duelParticipants,
  duels,
  ledger,
  userQuestionState,
} from '../src/core/db/schema/activity.js';
import { proEvents } from '../src/core/db/schema/pro.js';
import { withTx } from '../src/core/db/tx.js';
import type { RootDatabase, Tx } from '../src/core/db/tx.js';
import { createLogger } from '../src/core/logger/logger.js';

export const DEFAULT_LOAD_USERS = 1000;
export const DEFAULT_LOAD_PRO_USERS = 100;
export const DEFAULT_LOAD_USER_PASSWORD = 'LoadTestPass123!';
export const LOAD_PRO_DURATION_DAYS = 365;
export const LOAD_USER_EMAIL_PREFIX = 'load-user-';
export const LOAD_USER_EMAIL_DOMAIN = '@example.uz';
export const LOAD_USER_EMAIL_PATTERN = `${LOAD_USER_EMAIL_PREFIX}%${LOAD_USER_EMAIL_DOMAIN}`;

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const BATCH_SIZE = 500;
const FORBIDDEN_HOSTNAMES = new Set(['myhuquqpro.uz', 'www.myhuquqpro.uz']);

export type LoadSeedGuardOptions = {
  allowLoadSeed?: string | undefined;
  appUrl?: string | undefined;
};

export type SeedLoadUsersOptions = LoadSeedGuardOptions & {
  totalUsers?: number | undefined;
  proUsers?: number | undefined;
  password?: string | undefined;
  now?: (() => Date) | undefined;
};

export type SeedLoadUsersResult = {
  total: number;
  proUsers: number;
  inserted: number;
  updated: number;
  unchanged: number;
};

export type CleanLoadUsersResult = {
  deletedUsers: number;
};

export function formatLoadUserEmail(index: number): string {
  return `${LOAD_USER_EMAIL_PREFIX}${String(index).padStart(4, '0')}${LOAD_USER_EMAIL_DOMAIN}`;
}

export function parseLoadSeedArgs(argv: readonly string[]): { clean: boolean } {
  const args = argv.filter((arg) => arg !== '--');
  const unknown = args.filter((arg) => arg !== '--clean');
  if (unknown.length > 0) {
    throw new Error(`Unknown argument(s): ${unknown.join(', ')}`);
  }
  return { clean: args.includes('--clean') };
}

export function assertLoadSeedAllowed(options: LoadSeedGuardOptions): void {
  if (options.allowLoadSeed !== 'true') {
    throw new Error('seed:load-users requires ALLOW_LOAD_SEED=true');
  }

  const rawAppUrl = options.appUrl?.trim();
  if (!rawAppUrl) {
    throw new Error('seed:load-users requires APP_URL');
  }

  let parsed: URL;
  try {
    parsed = new URL(rawAppUrl);
  } catch {
    throw new Error('seed:load-users received invalid APP_URL');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (!hostname || FORBIDDEN_HOSTNAMES.has(hostname)) {
    throw new Error('seed:load-users cannot run against production APP_URL');
  }
}

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function deleteByIds(
  chunks: readonly (readonly string[])[],
  exec: (ids: string[]) => Promise<unknown>,
): Promise<void> {
  for (const chunk of chunks) {
    await exec([...chunk]);
  }
}

async function findLoadUserIds(tx: Tx): Promise<string[]> {
  const rows = await tx
    .select({ id: users.id })
    .from(users)
    .where(like(users.email, LOAD_USER_EMAIL_PATTERN));
  return rows.map((row) => row.id);
}

export async function seedLoadUsers(
  db: RootDatabase,
  options: SeedLoadUsersOptions = {},
): Promise<SeedLoadUsersResult> {
  assertLoadSeedAllowed({
    allowLoadSeed: options.allowLoadSeed ?? process.env['ALLOW_LOAD_SEED'],
    appUrl: options.appUrl ?? process.env['APP_URL'],
  });

  const totalUsers = options.totalUsers ?? DEFAULT_LOAD_USERS;
  const proUsers = options.proUsers ?? DEFAULT_LOAD_PRO_USERS;

  if (!Number.isInteger(totalUsers) || totalUsers < 0) {
    throw new Error('totalUsers must be a non-negative integer');
  }
  if (!Number.isInteger(proUsers) || proUsers < 0 || proUsers > totalUsers) {
    throw new Error('proUsers must be an integer between 0 and totalUsers');
  }

  if (totalUsers === 0) {
    return { total: 0, proUsers: 0, inserted: 0, updated: 0, unchanged: 0 };
  }

  const rawPassword = options.password ?? process.env['LOAD_USER_PASSWORD'];
  const password =
    rawPassword !== undefined && rawPassword.length > 0 ? rawPassword : DEFAULT_LOAD_USER_PASSWORD;
  const passwordHash = await hashPassword(password);

  const currentTime = (options.now ?? (() => new Date()))();
  const proUntilTarget = new Date(currentTime.getTime() + LOAD_PRO_DURATION_DAYS * MS_PER_DAY);

  const specs = Array.from({ length: totalUsers }, (_, idx) => {
    const number = idx + 1;
    return {
      email: formatLoadUserEmail(number),
      name: `Load User ${String(number).padStart(4, '0')}`,
      grantPro: number <= proUsers,
    };
  });

  return withTx(db, async (tx) => {
    const existingByEmail = new Map<string, { id: string; proUntil: Date | null }>();
    const emailChunks = chunkArray(
      specs.map((spec) => spec.email),
      BATCH_SIZE,
    );

    for (const emailChunk of emailChunks) {
      const existingRows = await tx
        .select({
          id: users.id,
          email: users.email,
          proUntil: users.proUntil,
        })
        .from(users)
        .where(and(inArray(users.email, emailChunk), isNull(users.deletedAt)));

      for (const row of existingRows) {
        if (row.email !== null) {
          existingByEmail.set(row.email.toLowerCase(), { id: row.id, proUntil: row.proUntil });
        }
      }
    }

    const toInsert: (typeof specs)[number][] = [];
    const toUpdateProIds: string[] = [];
    let unchanged = 0;

    for (const spec of specs) {
      const existing = existingByEmail.get(spec.email);
      if (!existing) {
        toInsert.push(spec);
        continue;
      }

      if (spec.grantPro && (!existing.proUntil || existing.proUntil <= currentTime)) {
        toUpdateProIds.push(existing.id);
        continue;
      }

      unchanged += 1;
    }

    const proEventsToInsert: {
      userId: string;
      source: 'admin';
      days: number;
      proUntilAfter: Date;
    }[] = [];

    const specByEmail = new Map(specs.map((spec) => [spec.email, spec]));

    for (const insertChunk of chunkArray(toInsert, BATCH_SIZE)) {
      const insertedRows = await tx
        .insert(users)
        .values(
          insertChunk.map((spec) => ({
            email: spec.email,
            name: spec.name,
            passwordHash,
            role: 'user' as const,
            isOwner: false,
            locale: DEFAULT_LOCALE,
            proUntil: spec.grantPro ? proUntilTarget : null,
          })),
        )
        .returning({ id: users.id, email: users.email });

      for (const row of insertedRows) {
        const spec = row.email !== null ? specByEmail.get(row.email.toLowerCase()) : undefined;
        if (spec?.grantPro) {
          proEventsToInsert.push({
            userId: row.id,
            source: 'admin',
            days: LOAD_PRO_DURATION_DAYS,
            proUntilAfter: proUntilTarget,
          });
        }
      }
    }

    for (const updateIdChunk of chunkArray(toUpdateProIds, BATCH_SIZE)) {
      await tx
        .update(users)
        .set({ proUntil: proUntilTarget })
        .where(and(inArray(users.id, updateIdChunk), isNull(users.deletedAt)));

      for (const userId of updateIdChunk) {
        proEventsToInsert.push({
          userId,
          source: 'admin',
          days: LOAD_PRO_DURATION_DAYS,
          proUntilAfter: proUntilTarget,
        });
      }
    }

    for (const proEventChunk of chunkArray(proEventsToInsert, BATCH_SIZE)) {
      await tx.insert(proEvents).values(proEventChunk);
    }

    return {
      total: totalUsers,
      proUsers,
      inserted: toInsert.length,
      updated: toUpdateProIds.length,
      unchanged,
    };
  });
}

export async function cleanLoadUsers(
  db: RootDatabase,
  options: LoadSeedGuardOptions = {},
): Promise<CleanLoadUsersResult> {
  assertLoadSeedAllowed({
    allowLoadSeed: options.allowLoadSeed ?? process.env['ALLOW_LOAD_SEED'],
    appUrl: options.appUrl ?? process.env['APP_URL'],
  });

  return withTx(db, async (tx) => {
    const loadUserIds = await findLoadUserIds(tx);
    if (loadUserIds.length === 0) {
      return { deletedUsers: 0 };
    }

    const idChunks = chunkArray(loadUserIds, BATCH_SIZE);

    await deleteByIds(idChunks, (ids) =>
      tx.delete(certificates).where(inArray(certificates.userId, ids)),
    );
    await deleteByIds(idChunks, (ids) =>
      tx.delete(duelParticipants).where(inArray(duelParticipants.userId, ids)),
    );
    await deleteByIds(idChunks, (ids) => tx.delete(duels).where(inArray(duels.creatorId, ids)));
    await deleteByIds(idChunks, (ids) => tx.delete(attempts).where(inArray(attempts.userId, ids)));
    await deleteByIds(idChunks, (ids) =>
      tx.delete(proEvents).where(inArray(proEvents.userId, ids)),
    );
    await deleteByIds(idChunks, (ids) => tx.delete(ledger).where(inArray(ledger.userId, ids)));
    await deleteByIds(idChunks, (ids) =>
      tx.delete(courseProgress).where(inArray(courseProgress.userId, ids)),
    );
    await deleteByIds(idChunks, (ids) =>
      tx.delete(userQuestionState).where(inArray(userQuestionState.userId, ids)),
    );
    await deleteByIds(idChunks, (ids) =>
      tx.delete(refreshTokens).where(inArray(refreshTokens.userId, ids)),
    );
    await deleteByIds(idChunks, (ids) => tx.delete(users).where(inArray(users.id, ids)));

    return { deletedUsers: loadUserIds.length };
  });
}

async function runCli(): Promise<void> {
  const { clean } = parseLoadSeedArgs(process.argv.slice(2));
  const env = parseEnv(process.env);
  const guardOptions: LoadSeedGuardOptions = {
    allowLoadSeed: process.env['ALLOW_LOAD_SEED'],
    appUrl: env.APP_URL,
  };
  assertLoadSeedAllowed(guardOptions);

  const logger = createLogger({ level: env.LOG_LEVEL, pretty: env.NODE_ENV === 'development' });
  const dbHandle = createDb({ url: env.DATABASE_URL, logger });

  try {
    const result = clean
      ? await cleanLoadUsers(dbHandle.db, guardOptions)
      : await seedLoadUsers(dbHandle.db, guardOptions);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } finally {
    await dbHandle.close();
  }
}

const isMain =
  process.argv[1] !== undefined &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMain) {
  runCli().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`seed:load-users failed: ${message}\n`);
    process.exitCode = 1;
  });
}
