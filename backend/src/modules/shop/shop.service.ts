import { createCache } from '../../core/cache/cache.js';
import { CACHE_KEYS, CACHE_TTL } from '../../core/cache/keys.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { CACHE_OP_TIMEOUT_MS } from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import type { Logger } from '../../core/logger/logger.js';
import { findActiveShopItems } from './shop.repository.js';
import { shopResponseSchema } from './shop.schema.js';
import type { ShopResponse } from './shop.schema.js';

export type ShopServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number;
};

export type InvalidateShopCacheDeps = {
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number;
};

export type ShopService = {
  listItems: () => Promise<ShopResponse>;
};

export async function invalidateShopCache({
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: InvalidateShopCacheDeps): Promise<void> {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });
  await cache.invalidateKey(CACHE_KEYS.shopList);
}

export function createShopService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: ShopServiceDeps): ShopService {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });

  return {
    async listItems(): Promise<ShopResponse> {
      return cache.getOrSet({
        key: CACHE_KEYS.shopList,
        ttlSeconds: CACHE_TTL.shopList,
        schema: shopResponseSchema,
        fn: async () => ({ items: await findActiveShopItems(db) }),
      });
    },
  };
}
