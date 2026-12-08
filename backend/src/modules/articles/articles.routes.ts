import { Router } from 'express';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { createArticlesController } from './articles.controller.js';
import { articleDetailQuerySchema, listArticlesQuerySchema } from './articles.schema.js';
import { createArticlesService } from './articles.service.js';

export type ArticlesRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
};

export function createArticlesRouter({ db, redis, logger }: ArticlesRouterDeps): Router {
  const service = createArticlesService({ db, redis, logger });
  const controller = createArticlesController(service);

  const router = Router();
  router.get('/', validate({ query: listArticlesQuerySchema }), controller.list);
  router.get('/:slug', validate({ query: articleDetailQuerySchema }), controller.getBySlug);
  return router;
}
