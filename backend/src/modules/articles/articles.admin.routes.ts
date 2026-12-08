import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { AuthGuards } from '../../core/auth/guards.js';
import { getAuthUser } from '../../core/auth/guards.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { ARTICLE_ADMIN_RATE_LIMIT } from '../../core/config/articles.js';
import { RATE_LIMIT_WINDOW_MS } from '../../core/config/constants.js';
import type { Env } from '../../core/config/env.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { createRateLimit } from '../../core/http/rate-limit.js';
import { createRequireSameOrigin } from '../../core/http/require-same-origin.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Revalidator } from '../../core/revalidate/revalidate.js';
import { createArticlesController } from './articles.controller.js';
import {
  adminListArticlesQuerySchema,
  articleIdParamsSchema,
  createArticleBodySchema,
  previewArticleBodySchema,
  updateArticleBodySchema,
} from './articles.schema.js';
import { createArticlesService } from './articles.service.js';

export type AdminArticlesRouterDeps = {
  db: RootDatabase;
  env: Pick<Env, 'APP_URL'>;
  redis: RedisHandle | null;
  logger: Logger;
  guards: AuthGuards;
  revalidator: Revalidator;
  now?: (() => Date) | undefined;
};

const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

export function createAdminArticlesRouter({
  db,
  env,
  redis,
  logger,
  guards,
  revalidator,
  now,
}: AdminArticlesRouterDeps): Router {
  const service = createArticlesService({ db, redis, logger, revalidator, now });
  const controller = createArticlesController(service);
  const requireSameOrigin = createRequireSameOrigin(env.APP_URL);
  const writeLimiter = createRateLimit({
    name: 'admin-articles-write',
    limit: ARTICLE_ADMIN_RATE_LIMIT,
    windowMs: RATE_LIMIT_WINDOW_MS,
    redis,
    logger,
    keyGenerator: (req) => `admin:${getAuthUser(req).id}`,
  });

  const router = Router();
  router.use(noStore, guards.requireAuth, guards.requireAdmin);

  router.get('/', validate({ query: adminListArticlesQuerySchema }), controller.adminList);
  router.post(
    '/preview',
    requireSameOrigin,
    writeLimiter,
    validate({ body: previewArticleBodySchema }),
    controller.preview,
  );
  router.get('/:id', validate({ params: articleIdParamsSchema }), controller.adminGetById);
  router.post(
    '/',
    requireSameOrigin,
    writeLimiter,
    validate({ body: createArticleBodySchema }),
    controller.create,
  );
  router.patch(
    '/:id',
    requireSameOrigin,
    writeLimiter,
    validate({ params: articleIdParamsSchema, body: updateArticleBodySchema }),
    controller.update,
  );
  router.post(
    '/:id/publish',
    requireSameOrigin,
    writeLimiter,
    validate({ params: articleIdParamsSchema }),
    controller.publish,
  );
  router.post(
    '/:id/unpublish',
    requireSameOrigin,
    writeLimiter,
    validate({ params: articleIdParamsSchema }),
    controller.unpublish,
  );
  router.delete(
    '/:id',
    requireSameOrigin,
    writeLimiter,
    validate({ params: articleIdParamsSchema }),
    controller.remove,
  );

  return router;
}
