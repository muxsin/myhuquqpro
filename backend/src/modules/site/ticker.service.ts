import { invalidateCache, readJsonCache, writeJsonCache } from '../../core/cache/json-cache.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  CACHE_OP_TIMEOUT_MS,
  TICKER_CACHE_KEY,
  TICKER_CACHE_TTL_SECONDS,
} from '../../core/config/constants.js';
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
  await invalidateCache({
    redis,
    logger,
    key: TICKER_CACHE_KEY,
    timeoutMs: cacheTimeoutMs,
  });
}

export function createTickerService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: TickerServiceDeps): TickerService {
  return {
    async getTicker(): Promise<PublicTickerResponse> {
      const cached = await readJsonCache({
        redis,
        logger,
        key: TICKER_CACHE_KEY,
        schema: publicTickerResponseSchema,
        timeoutMs: cacheTimeoutMs,
      });
      if (cached) return cached;

      const raw = await findTickerSetting(db);
      const response = normalizeTickerSetting(raw, { fallbackWhenEmpty: false });

      await writeJsonCache({
        redis,
        logger,
        key: TICKER_CACHE_KEY,
        value: response,
        ttlSeconds: TICKER_CACHE_TTL_SECONDS,
        timeoutMs: cacheTimeoutMs,
      });

      return response;
    },
  };
}
