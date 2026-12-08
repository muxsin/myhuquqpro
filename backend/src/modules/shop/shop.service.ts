import { invalidateCache, readJsonCache, writeJsonCache } from '../../core/cache/json-cache.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  CACHE_OP_TIMEOUT_MS,
  SHOP_CACHE_KEY,
  SHOP_CACHE_TTL_SECONDS,
} from '../../core/config/constants.js';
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
  await invalidateCache({
    redis,
    logger,
    key: SHOP_CACHE_KEY,
    timeoutMs: cacheTimeoutMs,
  });
}

export function createShopService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: ShopServiceDeps): ShopService {
  return {
    async listItems(): Promise<ShopResponse> {
      const cached = await readJsonCache({
        redis,
        logger,
        key: SHOP_CACHE_KEY,
        schema: shopResponseSchema,
        timeoutMs: cacheTimeoutMs,
      });
      if (cached) return cached;

      const rows = await findActiveShopItems(db);
      const response: ShopResponse = { items: rows };

      await writeJsonCache({
        redis,
        logger,
        key: SHOP_CACHE_KEY,
        value: response,
        ttlSeconds: SHOP_CACHE_TTL_SECONDS,
        timeoutMs: cacheTimeoutMs,
      });

      return response;
    },
  };
}
