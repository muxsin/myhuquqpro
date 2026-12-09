import type { z } from 'zod';
import { CACHE_OP_TIMEOUT_MS } from '../config/constants.js';
import { DUEL_LIVE_STATE_KEY_PREFIX } from '../config/duels.js';
import type { Logger } from '../logger/logger.js';
import {
  invalidateCache,
  invalidateCacheByPrefix,
  readJsonCache,
  writeJsonCache,
} from './json-cache.js';
import type { RedisHandle } from './redis.js';

export type CreateCacheOptions = {
  redis: RedisHandle | null;
  logger: Logger;
  timeoutMs?: number | undefined;
  scanCount?: number | undefined;
  maxIterations?: number | undefined;
};

export type CacheGetOrSetOptions<T> = {
  key: string;
  ttlSeconds: number;
  schema: z.ZodType<T>;
  fn: () => Promise<T>;
  shouldCache?: boolean | ((value: T) => boolean) | undefined;
};

export type CacheInvalidatePrefixOptions = {
  scanCount?: number | undefined;
  maxIterations?: number | undefined;
};

export type CacheHelper = {
  getOrSet: <T>(options: CacheGetOrSetOptions<T>) => Promise<T>;
  invalidateKey: (key: string) => Promise<void>;
  invalidate: (prefix: string, options?: CacheInvalidatePrefixOptions) => Promise<void>;
};

function assertSafeKey(key: string): void {
  if (key.trim().length === 0) {
    throw new Error('Cache key must not be empty');
  }
  if (key.startsWith(DUEL_LIVE_STATE_KEY_PREFIX)) {
    throw new Error(`Refusing to access protected key: ${key}`);
  }
}

function assertSafePrefix(prefix: string): void {
  if (prefix.trim().length === 0) {
    throw new Error('Cache prefix must not be empty');
  }
  if (
    prefix.startsWith(DUEL_LIVE_STATE_KEY_PREFIX) ||
    DUEL_LIVE_STATE_KEY_PREFIX.startsWith(prefix)
  ) {
    throw new Error(`Refusing to invalidate protected prefix: ${prefix}`);
  }
}

function resolveShouldCache<T>(
  shouldCache: boolean | ((value: T) => boolean) | undefined,
  value: T,
): boolean {
  if (shouldCache === undefined) return true;
  return typeof shouldCache === 'function' ? shouldCache(value) : shouldCache;
}

export function createCache({
  redis,
  logger,
  timeoutMs = CACHE_OP_TIMEOUT_MS,
  scanCount,
  maxIterations,
}: CreateCacheOptions): CacheHelper {
  return {
    async getOrSet<T>({
      key,
      ttlSeconds,
      schema,
      fn,
      shouldCache,
    }: CacheGetOrSetOptions<T>): Promise<T> {
      assertSafeKey(key);

      const cached = await readJsonCache({
        redis,
        logger,
        key,
        schema,
        timeoutMs,
      });
      if (cached !== null) return cached;

      const fresh = await fn();
      if (resolveShouldCache(shouldCache, fresh)) {
        await writeJsonCache({
          redis,
          logger,
          key,
          value: fresh,
          ttlSeconds,
          timeoutMs,
        });
      }
      return fresh;
    },

    async invalidateKey(key: string): Promise<void> {
      assertSafeKey(key);
      await invalidateCache({
        redis,
        logger,
        key,
        timeoutMs,
      });
    },

    async invalidate(prefix: string, options?: CacheInvalidatePrefixOptions): Promise<void> {
      assertSafePrefix(prefix);
      await invalidateCacheByPrefix({
        redis,
        logger,
        prefix,
        timeoutMs,
        scanCount: options?.scanCount ?? scanCount,
        maxIterations: options?.maxIterations ?? maxIterations,
      });
    },
  };
}
