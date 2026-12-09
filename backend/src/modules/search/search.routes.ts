import { Router } from 'express';
import { ipKeyGenerator } from 'express-rate-limit';
import type { RedisHandle } from '../../core/cache/redis.js';
import { RATE_LIMIT_WINDOW_MS, SEARCH_RATE_LIMIT } from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { createRateLimit } from '../../core/http/rate-limit.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { createSearchController } from './search.controller.js';
import { searchQuerySchema } from './search.schema.js';
import { createSearchService } from './search.service.js';

export type SearchRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
};

export function createSearchRouter({ db, redis, logger }: SearchRouterDeps): Router {
  const service = createSearchService({ db, redis, logger });
  const controller = createSearchController(service);

  const searchLimiter = createRateLimit({
    name: 'search',
    limit: SEARCH_RATE_LIMIT,
    windowMs: RATE_LIMIT_WINDOW_MS,
    redis,
    logger,
    keyGenerator: (req) => ipKeyGenerator(req.ip ?? '0.0.0.0'),
  });

  const router = Router();
  router.get('/', searchLimiter, validate({ query: searchQuerySchema }), controller.search);
  return router;
}
