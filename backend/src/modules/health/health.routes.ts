import { Router } from 'express';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { DbHandle } from '../../core/db/client.js';
import { createHealthController } from './health.controller.js';
import { createHealthService } from './health.service.js';

export function createHealthRouter(redis: RedisHandle | null, db: Pick<DbHandle, 'ping'>): Router {
  const controller = createHealthController(createHealthService(redis, db));
  const router = Router();
  router.get('/live', controller.live);
  router.get('/ready', controller.ready);
  return router;
}
