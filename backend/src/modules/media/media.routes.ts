import { Router } from 'express';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { createMediaController } from './media.controller.js';
import { listLecturesQuerySchema, listVideosQuerySchema } from './media.schema.js';
import { createMediaService } from './media.service.js';

export type MediaRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
};

export function createVideosRouter({ db, redis, logger }: MediaRouterDeps): Router {
  const service = createMediaService({ db, redis, logger });
  const controller = createMediaController(service);

  const router = Router();
  router.get('/', validate({ query: listVideosQuerySchema }), controller.listVideos);
  return router;
}

export function createLecturesRouter({ db, redis, logger }: MediaRouterDeps): Router {
  const service = createMediaService({ db, redis, logger });
  const controller = createMediaController(service);

  const router = Router();
  router.get('/', validate({ query: listLecturesQuerySchema }), controller.listLectures);
  return router;
}
