import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import express from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { RedisHandle } from './core/cache/redis.js';
import {
  API_PREFIX,
  JSON_BODY_LIMIT,
  RATE_LIMIT_WINDOW_MS,
  REQUEST_ID_HEADER,
} from './core/config/constants.js';
import type { Env } from './core/config/env.js';
import type { DbHandle } from './core/db/client.js';
import { createErrorHandler } from './core/http/error-handler.js';
import { notFound } from './core/http/not-found.js';
import { createRateLimit } from './core/http/rate-limit.js';
import { serializeError, serializeRequest } from './core/logger/logger.js';
import type { Logger } from './core/logger/logger.js';
import { createHealthRouter } from './modules/health/health.routes.js';

export type AppDeps = {
  env: Pick<Env, 'TRUST_PROXY' | 'RATE_LIMIT_PER_MINUTE'>;
  logger: Logger;
  redis: RedisHandle | null;
  db: Pick<DbHandle, 'ping'>;
};

export function createApp({ env, logger, redis, db }: AppDeps): Express {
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
  app.use(express.json({ limit: JSON_BODY_LIMIT }));
  app.use(cookieParser());

  app.use(`${API_PREFIX}/health`, createHealthRouter(redis, db));

  app.use(notFound);
  app.use(createErrorHandler(logger));
  return app;
}
