import type { Router } from 'express';
import { createOrderedService } from '../../core/admin/ordered-content.js';
import { createOrderedRouter } from '../../core/admin/ordered-router.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Revalidator } from '../../core/revalidate/revalidate.js';
import { adminShopRepository } from './shop.admin.repository.js';
import { shopItemIdParamsSchema, updateShopItemBodySchema } from './shop.admin.schema.js';
import { invalidateShopCache } from './shop.service.js';

export type AdminShopRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  revalidator?: Revalidator | undefined;
};

export function createAdminShopRouter({
  db,
  redis,
  logger,
  revalidator,
}: AdminShopRouterDeps): Router {
  const service = createOrderedService({
    db,
    logger,
    revalidator,
    entity: 'shop_item',
    revalidateEntity: 'shop',
    repository: adminShopRepository,
    afterCommit: () => invalidateShopCache({ redis, logger }),
  });

  return createOrderedRouter({
    service,
    patchSchema: updateShopItemBodySchema,
    idParamsSchema: shopItemIdParamsSchema,
    allowRemove: false,
  });
}
