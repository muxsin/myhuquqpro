import express, { Router } from 'express';
import type { RequestHandler } from 'express';
import { getAuthUser } from '../../core/auth/guards.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  ARTICLE_ADMIN_JSON_BODY_LIMIT,
  ARTICLE_ADMIN_RATE_LIMIT,
} from '../../core/config/articles.js';
import { RATE_LIMIT_WINDOW_MS } from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { createRateLimit } from '../../core/http/rate-limit.js';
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
  redis: RedisHandle | null;
  logger: Logger;
  revalidator: Revalidator;
  now?: (() => Date) | undefined;
};

export function createAdminArticlesRouter({
  db,
  redis,
  logger,
  revalidator,
  now,
}: AdminArticlesRouterDeps): Router {
  const service = createArticlesService({ db, redis, logger, revalidator, now });
  const controller = createArticlesController(service);
  const writeLimiter = createRateLimit({
    name: 'admin-articles-write',
    limit: ARTICLE_ADMIN_RATE_LIMIT,
    windowMs: RATE_LIMIT_WINDOW_MS,
    redis,
    logger,
    keyGenerator: (req) => `admin:${getAuthUser(req).id}`,
  });
  const jsonBody: RequestHandler = express.json({ limit: ARTICLE_ADMIN_JSON_BODY_LIMIT });

  const router = Router();

  router.get('/', validate({ query: adminListArticlesQuerySchema }), controller.adminList);
  router.post(
    '/preview',
    writeLimiter,
    jsonBody,
    validate({ body: previewArticleBodySchema }),
    controller.preview,
  );
  router.get('/:id', validate({ params: articleIdParamsSchema }), controller.adminGetById);
  router.post(
    '/',
    writeLimiter,
    jsonBody,
    validate({ body: createArticleBodySchema }),
    controller.create,
  );
  router.patch(
    '/:id',
    writeLimiter,
    jsonBody,
    validate({ params: articleIdParamsSchema, body: updateArticleBodySchema }),
    controller.update,
  );
  router.post(
    '/:id/publish',
    writeLimiter,
    validate({ params: articleIdParamsSchema }),
    controller.publish,
  );
  router.post(
    '/:id/unpublish',
    writeLimiter,
    validate({ params: articleIdParamsSchema }),
    controller.unpublish,
  );
  router.delete(
    '/:id',
    writeLimiter,
    validate({ params: articleIdParamsSchema }),
    controller.remove,
  );

  return router;
}
