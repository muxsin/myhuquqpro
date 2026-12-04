import { Router } from 'express';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { createTopicsController } from './topics.controller.js';
import { topicsQuerySchema } from './topics.schema.js';
import { createTopicsService } from './topics.service.js';

export type TopicsRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
};

export function createTopicsRouter({ db, redis, logger }: TopicsRouterDeps): Router {
  const service = createTopicsService({ db, redis, logger });
  const controller = createTopicsController(service);

  const router = Router();
  router.get('/', validate({ query: topicsQuerySchema }), controller.listTopics);
  return router;
}
