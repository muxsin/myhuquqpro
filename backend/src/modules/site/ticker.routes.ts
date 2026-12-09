import { Router } from 'express';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { tickerQuerySchema } from './ticker.schema.js';
import { createTickerService } from './ticker.service.js';

export type TickerRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
};

export function createTickerRouter({ db, redis, logger }: TickerRouterDeps): Router {
  const service = createTickerService({ db, redis, logger });

  const router = Router();
  router.get('/', validate({ query: tickerQuerySchema }), async (_req, res) => {
    const result = await service.getTicker();
    res.status(200).json(result);
  });
  return router;
}
