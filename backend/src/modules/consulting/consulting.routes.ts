import { Router } from 'express';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { createConsultingController } from './consulting.controller.js';
import { listConsultingQuerySchema } from './consulting.schema.js';
import { createConsultingService } from './consulting.service.js';

export type ConsultingRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
};

export function createConsultingRouter({ db, redis, logger }: ConsultingRouterDeps): Router {
  const service = createConsultingService({ db, redis, logger });
  const controller = createConsultingController(service);

  const router = Router();
  router.get('/', validate({ query: listConsultingQuerySchema }), controller.listCases);
  return router;
}

export function createLawsRouter({ db, redis, logger }: ConsultingRouterDeps): Router {
  const service = createConsultingService({ db, redis, logger });
  const controller = createConsultingController(service);

  const router = Router();
  router.get('/', validate({ query: listConsultingQuerySchema }), controller.listLaws);
  return router;
}
