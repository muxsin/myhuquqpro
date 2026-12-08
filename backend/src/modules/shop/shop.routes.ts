import { Router } from 'express';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { createShopController } from './shop.controller.js';
import { shopQuerySchema } from './shop.schema.js';
import { createShopService } from './shop.service.js';

export type ShopRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
};

export function createShopRouter({ db, redis, logger }: ShopRouterDeps): Router {
  const service = createShopService({ db, redis, logger });
  const controller = createShopController(service);

  const router = Router();
  router.get('/', validate({ query: shopQuerySchema }), controller.listItems);
  return router;
}
