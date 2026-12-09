import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { AuthGuards } from '../../core/auth/guards.js';
import { getAuthUser } from '../../core/auth/guards.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { ADMIN_RATE_LIMIT } from '../../core/config/admin.js';
import { RATE_LIMIT_WINDOW_MS } from '../../core/config/constants.js';
import type { Env } from '../../core/config/env.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { createRateLimit } from '../../core/http/rate-limit.js';
import { createRequireSameOrigin } from '../../core/http/require-same-origin.js';
import type { Logger } from '../../core/logger/logger.js';
import { createAuditLogRouter } from './audit-log.routes.js';

export type AdminRouterDeps = {
  db: RootDatabase;
  env: Pick<Env, 'APP_URL'>;
  redis: RedisHandle | null;
  logger: Logger;
  guards: AuthGuards;
  domains: readonly AdminDomainRouter[];
};

export type AdminDomainRouter = { path: `/${string}`; router: Router };

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

export function createAdminRouter(deps: AdminRouterDeps): Router {
  const { db, env, redis, logger, guards, domains } = deps;

  const sameOrigin = createRequireSameOrigin(env.APP_URL);
  const requireSameOriginOnWrites: RequestHandler = (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }
    sameOrigin(req, res, next);
  };

  const limiter = createRateLimit({
    name: 'admin',
    limit: ADMIN_RATE_LIMIT,
    windowMs: RATE_LIMIT_WINDOW_MS,
    redis,
    logger,
    keyGenerator: (req) => `admin:${getAuthUser(req).id}`,
  });

  const router = Router();
  router.use(noStore, guards.requireAuth, guards.requireAdmin, requireSameOriginOnWrites, limiter);

  for (const domain of domains) {
    router.use(domain.path, domain.router);
  }
  router.use('/audit-log', createAuditLogRouter({ db }));

  return router;
}
