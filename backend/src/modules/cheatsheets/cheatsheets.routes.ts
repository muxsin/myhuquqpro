import { Router } from 'express';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { createCheatsheetsController } from './cheatsheets.controller.js';
import { listCheatsheetQuerySchema } from './cheatsheets.schema.js';
import { createCheatsheetsService } from './cheatsheets.service.js';

export type CheatsheetsRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
};

export function createCheatsheetsRouter({ db, redis, logger }: CheatsheetsRouterDeps): Router {
  const service = createCheatsheetsService({ db, redis, logger });
  const controller = createCheatsheetsController(service);

  const router = Router();
  router.get('/', validate({ query: listCheatsheetQuerySchema }), controller.listItems);
  return router;
}
