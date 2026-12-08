import { Router } from 'express';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { createLegalEnglishController } from './legal-english.controller.js';
import { listLegalEnglishQuerySchema } from './legal-english.schema.js';
import { createLegalEnglishService } from './legal-english.service.js';

export type LegalEnglishRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
};

export function createLegalEnglishRouter({ db, redis, logger }: LegalEnglishRouterDeps): Router {
  const service = createLegalEnglishService({ db, redis, logger });
  const controller = createLegalEnglishController(service);

  const router = Router();
  router.get('/', validate({ query: listLegalEnglishQuerySchema }), controller.listAll);
  return router;
}
