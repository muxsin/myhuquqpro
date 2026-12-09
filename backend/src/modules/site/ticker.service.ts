import { createCache } from '../../core/cache/cache.js';
import { CACHE_KEYS, CACHE_TTL } from '../../core/cache/keys.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { CACHE_OP_TIMEOUT_MS } from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import type { Logger } from '../../core/logger/logger.js';
import { findTickerSetting } from './site.repository.js';
import { normalizeTickerSetting } from './ticker.lib.js';
import { publicTickerResponseSchema } from './ticker.schema.js';
import type { PublicTickerResponse } from './ticker.schema.js';

export type TickerServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number | undefined;
};

export type InvalidateTickerCacheDeps = {
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number | undefined;
};

export type TickerService = {
  getTicker: () => Promise<PublicTickerResponse>;
};

export async function invalidateTickerCache({
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: InvalidateTickerCacheDeps): Promise<void> {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });
  await cache.invalidateKey(CACHE_KEYS.siteTicker);
}

export function createTickerService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: TickerServiceDeps): TickerService {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });

  return {
    async getTicker(): Promise<PublicTickerResponse> {
      return cache.getOrSet({
        key: CACHE_KEYS.siteTicker,
        ttlSeconds: CACHE_TTL.siteTicker,
        schema: publicTickerResponseSchema,
        fn: async () => {
          const raw = await findTickerSetting(db);
          return normalizeTickerSetting(raw, { fallbackWhenEmpty: false });
        },
      });
    },
  };
}
