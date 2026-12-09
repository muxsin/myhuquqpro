import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import express from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { AttemptPolicy } from './core/attempts/policy.js';
import { createGoogleVerifier } from './core/auth/google.js';
import type { GoogleVerifier } from './core/auth/google.js';
import { createAuthGuards } from './core/auth/guards.js';
import type { RedisHandle } from './core/cache/redis.js';
import {
  API_PREFIX,
  JSON_BODY_LIMIT,
  RATE_LIMIT_WINDOW_MS,
  REQUEST_ID_HEADER,
} from './core/config/constants.js';
import { ARTICLE_ADMIN_JSON_BODY_LIMIT } from './core/config/articles.js';
import { QUESTION_IMPORT_JSON_LIMIT } from './core/config/questions.js';
import type { Env } from './core/config/env.js';
import type { DbHandle } from './core/db/client.js';
import { createErrorHandler } from './core/http/error-handler.js';
import { notFound } from './core/http/not-found.js';
import { createRateLimit } from './core/http/rate-limit.js';
import { serializeError, serializeRequest } from './core/logger/logger.js';
import type { Logger } from './core/logger/logger.js';
import { createMailer } from './core/mail/mailer.js';
import type { Mailer } from './core/mail/mailer.js';
import { createRevalidator } from './core/revalidate/revalidate.js';
import type { Revalidator } from './core/revalidate/revalidate.js';
import { createAdminRouter } from './modules/admin/admin.router.js';
import { createAdminArticlesRouter } from './modules/articles/articles.admin.routes.js';
import { createArticlesRouter } from './modules/articles/articles.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createAdminCheatsheetRouter } from './modules/cheatsheets/cheatsheets.admin.routes.js';
import { createAdminConsultingRouters } from './modules/consulting/consulting.admin.routes.js';
import { createAdminLegalEnglishRouters } from './modules/legal-english/legal-english.admin.routes.js';
import { createAdminVideosRouter } from './modules/media/media.admin.routes.js';
import { createAdminShopRouter } from './modules/shop/shop.admin.routes.js';
import { createAdminSiteRouters } from './modules/site/site.admin.routes.js';
import { createCheatsheetsRouter } from './modules/cheatsheets/cheatsheets.routes.js';
import {
  createConsultingRouter,
  createLawsRouter,
} from './modules/consulting/consulting.routes.js';
import {
  createCertificatesRouter,
  createMyCertificatesRouter,
} from './modules/course/certificates.routes.js';
import { createCourseS2Policy, createCourseS3Policy } from './modules/course/course.policies.js';
import { createCourseRouter } from './modules/course/course.routes.js';
import { createExamPolicy } from './modules/exams/exam.policy.js';
import { createDuelPolicy } from './modules/duels/duels.kind-policy.js';
import { createDuelsRouter, createMyDuelsRouter } from './modules/duels/duels.routes.js';
import type { LiveDuelState } from './modules/duels/live/live.engine.js';
import type { LiveStateStore } from './modules/duels/live/live.state.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { createLegalEnglishPolicy } from './modules/legal-english/legal-english.kind-policy.js';
import { createLegalEnglishRouter } from './modules/legal-english/legal-english.routes.js';
import { createLecturesRouter, createVideosRouter } from './modules/media/media.routes.js';
import { createAttemptsRouter } from './modules/practice/attempts.routes.js';
import { createNotebookRouter } from './modules/practice/notebook.routes.js';
import { createDemoPolicy } from './modules/practice/policies/demo.js';
import { createNotebookPolicy } from './modules/practice/policies/notebook.js';
import { createPracticePolicy } from './modules/practice/policies/practice.js';
import { createResultsRouter } from './modules/practice/results.routes.js';
import { createAdminProCodesRouter } from './modules/pro/pro.admin.routes.js';
import { createProRouter } from './modules/pro/pro.routes.js';
import { createLeaderboardRouter } from './modules/progress/leaderboard.routes.js';
import { createRewardsService } from './modules/progress/rewards.service.js';
import { createShopRouter } from './modules/shop/shop.routes.js';
import { createAdminLecturesRouter } from './modules/lectures/lectures.admin.routes.js';
import { createAdminQuestionsRouter } from './modules/questions/questions.admin.routes.js';
import { createAdminTopicsRouter } from './modules/topics/topics.admin.routes.js';
import { createTopicsRouter } from './modules/topics/topics.routes.js';
import { createAdminUsersRouter } from './modules/users/users.admin.routes.js';
import { createUsersRouter } from './modules/users/users.routes.js';

export type AppEnv = Pick<
  Env,
  | 'NODE_ENV'
  | 'TRUST_PROXY'
  | 'RATE_LIMIT_PER_MINUTE'
  | 'JWT_ACCESS_SECRET'
  | 'ACCESS_TOKEN_TTL_MINUTES'
  | 'REFRESH_TOKEN_TTL_DAYS'
  | 'COOKIE_SECURE'
  | 'GOOGLE_CLIENT_ID'
  | 'APP_URL'
  | 'REVALIDATE_URL'
  | 'REVALIDATE_SECRET'
  | 'SMTP_HOST'
  | 'SMTP_PORT'
  | 'SMTP_USER'
  | 'SMTP_PASSWORD'
  | 'MAIL_FROM'
>;

export type AppDeps = {
  env: AppEnv;
  logger: Logger;
  redis: RedisHandle | null;
  db: Pick<DbHandle, 'ping'> & Partial<Pick<DbHandle, 'db'>>;
  googleVerifier?: GoogleVerifier | undefined;
  mailer?: Mailer | undefined;
  revalidator?: Revalidator | undefined;
  now?: (() => Date) | undefined;
  extraAttemptPolicies?: readonly AttemptPolicy[] | undefined;
  liveStateStore?: LiveStateStore | undefined;
  onLiveDuelCreated?: ((state: LiveDuelState) => void | Promise<void>) | undefined;
  onLiveSeatJoined?: ((state: LiveDuelState) => void | Promise<void>) | undefined;
  onLiveDuelExpired?:
    ((duelId: string, userIds: readonly string[]) => void | Promise<void>) | undefined;
};

export function createApp({
  env,
  logger,
  redis,
  db,
  googleVerifier,
  mailer,
  revalidator,
  now,
  extraAttemptPolicies,
  liveStateStore,
  onLiveDuelCreated,
  onLiveSeatJoined,
  onLiveDuelExpired,
}: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(helmet());
  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => {
        const id = randomUUID();
        res.setHeader(REQUEST_ID_HEADER, id);
        return id;
      },
      serializers: { req: serializeRequest, err: serializeError },
      customLogLevel: (_req, res, error) => {
        if (error || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
    }),
  );
  app.use(
    createRateLimit({
      name: 'global',
      limit: env.RATE_LIMIT_PER_MINUTE,
      windowMs: RATE_LIMIT_WINDOW_MS,
      redis,
      logger,
    }),
  );
  app.use(`${API_PREFIX}/admin/articles`, express.json({ limit: ARTICLE_ADMIN_JSON_BODY_LIMIT }));
  app.use(
    `${API_PREFIX}/admin/questions/import`,
    express.json({ limit: QUESTION_IMPORT_JSON_LIMIT }),
  );
  app.use(express.json({ limit: JSON_BODY_LIMIT }));
  app.use(cookieParser());

  app.use(`${API_PREFIX}/health`, createHealthRouter(redis, db));

  if (db.db) {
    const guards = createAuthGuards({
      db: db.db,
      jwtAccessSecret: env.JWT_ACCESS_SECRET,
      cookieSecure: env.COOKIE_SECURE,
      now,
    });
    const resolvedGoogle =
      googleVerifier ?? createGoogleVerifier({ clientId: env.GOOGLE_CLIENT_ID });
    const resolvedMailer = mailer ?? createMailer({ env, logger });
    const resolvedRevalidator =
      revalidator ??
      createRevalidator({
        url: env.REVALIDATE_URL,
        secret: env.REVALIDATE_SECRET,
        logger,
      });
    app.use(
      `${API_PREFIX}/auth`,
      createAuthRouter({
        db: db.db,
        env,
        redis,
        logger,
        guards,
        googleVerifier: resolvedGoogle,
        mailer: resolvedMailer,
        now,
      }),
    );
    app.use(API_PREFIX, createUsersRouter({ db: db.db, guards }));
    app.use(`${API_PREFIX}/topics`, createTopicsRouter({ db: db.db, redis, logger }));
    app.use(`${API_PREFIX}/course`, createCourseRouter({ db: db.db, redis, logger, guards, now }));
    app.use(`${API_PREFIX}/certificates`, createCertificatesRouter({ db: db.db, redis, logger }));
    app.use(`${API_PREFIX}/me/certificates`, createMyCertificatesRouter({ db: db.db, guards }));
    app.use(
      `${API_PREFIX}/me/duels`,
      createMyDuelsRouter({ db: db.db, guards, now, liveStateStore, onLiveDuelExpired }),
    );
    app.use(`${API_PREFIX}/me/notebook`, createNotebookRouter({ db: db.db, guards, now }));
    app.use(`${API_PREFIX}/me/results`, createResultsRouter({ db: db.db, guards }));
    app.use(
      `${API_PREFIX}/duels`,
      createDuelsRouter({
        db: db.db,
        redis,
        logger,
        guards,
        now,
        liveStateStore,
        onLiveDuelCreated,
        onLiveSeatJoined,
        onLiveDuelExpired,
      }),
    );
    app.use(`${API_PREFIX}/pro`, createProRouter({ db: db.db, redis, logger, guards, now }));
    app.use(`${API_PREFIX}/shop`, createShopRouter({ db: db.db, redis, logger }));
    app.use(`${API_PREFIX}/videos`, createVideosRouter({ db: db.db, redis, logger }));
    app.use(`${API_PREFIX}/lectures`, createLecturesRouter({ db: db.db, redis, logger }));
    app.use(`${API_PREFIX}/cheatsheet`, createCheatsheetsRouter({ db: db.db, redis, logger }));
    app.use(`${API_PREFIX}/laws`, createLawsRouter({ db: db.db, redis, logger }));
    app.use(`${API_PREFIX}/legal-english`, createLegalEnglishRouter({ db: db.db, redis, logger }));
    app.use(`${API_PREFIX}/consulting`, createConsultingRouter({ db: db.db, redis, logger }));
    app.use(`${API_PREFIX}/articles`, createArticlesRouter({ db: db.db, redis, logger }));
    app.use(
      `${API_PREFIX}/admin`,
      createAdminRouter({
        db: db.db,
        env,
        redis,
        logger,
        guards,
        domains: [
          { path: '/users', router: createAdminUsersRouter({ db: db.db, now }) },
          { path: '/pro-codes', router: createAdminProCodesRouter({ db: db.db, now }) },
          {
            path: '/articles',
            router: createAdminArticlesRouter({
              db: db.db,
              redis,
              logger,
              revalidator: resolvedRevalidator,
              now,
            }),
          },
          {
            path: '/videos',
            router: createAdminVideosRouter({
              db: db.db,
              redis,
              logger,
              revalidator: resolvedRevalidator,
            }),
          },
          {
            path: '/cheatsheet',
            router: createAdminCheatsheetRouter({
              db: db.db,
              redis,
              logger,
              revalidator: resolvedRevalidator,
            }),
          },
          ...createAdminConsultingRouters({
            db: db.db,
            redis,
            logger,
            revalidator: resolvedRevalidator,
          }),
          ...createAdminLegalEnglishRouters({
            db: db.db,
            redis,
            logger,
            revalidator: resolvedRevalidator,
          }),
          {
            path: '/shop',
            router: createAdminShopRouter({
              db: db.db,
              redis,
              logger,
              revalidator: resolvedRevalidator,
            }),
          },
          ...createAdminSiteRouters({ db: db.db, logger, revalidator: resolvedRevalidator }),
          {
            path: '/questions',
            router: createAdminQuestionsRouter({
              db: db.db,
              redis,
              logger,
              revalidator: resolvedRevalidator,
              now,
            }),
          },
          {
            path: '/topics',
            router: createAdminTopicsRouter({
              db: db.db,
              redis,
              logger,
              revalidator: resolvedRevalidator,
            }),
          },
          {
            path: '/lectures',
            router: createAdminLecturesRouter({
              db: db.db,
              redis,
              logger,
              revalidator: resolvedRevalidator,
            }),
          },
        ],
      }),
    );
    app.use(
      `${API_PREFIX}/leaderboard`,
      createLeaderboardRouter({ db: db.db, redis, logger, guards }),
    );
    const rewardsService = createRewardsService({ redis, logger });
    const attemptPolicies: readonly AttemptPolicy[] = [
      createDemoPolicy(),
      createPracticePolicy(),
      createNotebookPolicy(),
      createExamPolicy({ db: db.db, redis, logger }),
      createCourseS2Policy(),
      createCourseS3Policy(),
      createLegalEnglishPolicy(),
      createDuelPolicy(),
      ...(extraAttemptPolicies ?? []),
    ];
    app.use(
      `${API_PREFIX}/attempts`,
      createAttemptsRouter({
        db: db.db,
        env,
        redis,
        logger,
        guards,
        policies: attemptPolicies,
        rewardsHook: rewardsService,
        now,
      }),
    );
  }

  app.use(notFound);
  app.use(createErrorHandler(logger));
  return app;
}
