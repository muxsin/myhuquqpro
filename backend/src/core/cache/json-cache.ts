import type { z } from 'zod';
import { CACHE_OP_TIMEOUT_MS } from '../config/constants.js';
import type { Logger } from '../logger/logger.js';
import type { RedisHandle } from './redis.js';
import { withTimeout } from './with-timeout.js';

export type CacheReadOptions<T> = {
  redis: RedisHandle | null;
  logger: Logger;
  key: string;
  schema: z.ZodType<T>;
  timeoutMs?: number | undefined;
};

export type CacheWriteOptions = {
  redis: RedisHandle | null;
  logger: Logger;
  key: string;
  value: unknown;
  ttlSeconds: number;
  timeoutMs?: number | undefined;
};

export type CacheInvalidateOptions = {
  redis: RedisHandle | null;
  logger: Logger;
  key: string;
  timeoutMs?: number | undefined;
};

export type CacheInvalidateByPrefixOptions = {
  redis: RedisHandle | null;
  logger: Logger;
  prefix: string;
  timeoutMs?: number | undefined;
  scanCount?: number | undefined;
  maxIterations?: number | undefined;
};

const DEFAULT_SCAN_COUNT = 100;
const DEFAULT_MAX_SCAN_ITERATIONS = 100;

function escapeScanPrefix(prefix: string): string {
  return prefix.replace(/[*?[\]\\]/g, '\\$&');
}

function activeRedis(redis: RedisHandle | null): RedisHandle | null {
  return redis?.isReady() ? redis : null;
}

export async function readJsonCache<T>({
  redis,
  logger,
  key,
  schema,
  timeoutMs = CACHE_OP_TIMEOUT_MS,
}: CacheReadOptions<T>): Promise<T | null> {
  const active = activeRedis(redis);
  if (!active) return null;

  try {
    const raw = await withTimeout(active.client.get(key), timeoutMs);
    if (raw === null) return null;
    const parsedJson: unknown = JSON.parse(raw);
    const result = schema.safeParse(parsedJson);
    if (!result.success) {
      logger.warn({ key, issues: result.error.issues }, 'cache payload failed schema check');
      return null;
    }
    return result.data;
  } catch (error) {
    logger.warn({ err: error, key }, 'cache read failed, falling back to database');
    return null;
  }
}

export async function writeJsonCache({
  redis,
  logger,
  key,
  value,
  ttlSeconds,
  timeoutMs = CACHE_OP_TIMEOUT_MS,
}: CacheWriteOptions): Promise<void> {
  const active = activeRedis(redis);
  if (!active) return;

  try {
    await withTimeout(active.client.set(key, JSON.stringify(value), 'EX', ttlSeconds), timeoutMs);
  } catch (error) {
    logger.warn({ err: error, key }, 'cache write failed');
  }
}

export async function invalidateCache({
  redis,
  logger,
  key,
  timeoutMs = CACHE_OP_TIMEOUT_MS,
}: CacheInvalidateOptions): Promise<void> {
  const active = activeRedis(redis);
  if (!active) return;

  try {
    await withTimeout(active.client.unlink(key), timeoutMs);
  } catch (error) {
    logger.warn({ err: error, key }, 'cache invalidation failed');
  }
}

export async function invalidateCacheByPrefix({
  redis,
  logger,
  prefix,
  timeoutMs = CACHE_OP_TIMEOUT_MS,
  scanCount = DEFAULT_SCAN_COUNT,
  maxIterations = DEFAULT_MAX_SCAN_ITERATIONS,
}: CacheInvalidateByPrefixOptions): Promise<void> {
  const active = activeRedis(redis);
  if (!active) return;

  const pattern = `${escapeScanPrefix(prefix)}*`;
  const count = Math.max(1, scanCount);
  const limit = Math.max(1, maxIterations);
  try {
    let cursor = '0';
    for (let iteration = 0; iteration < limit; iteration += 1) {
      const [nextCursor, keys] = await withTimeout(
        active.client.scan(cursor, 'MATCH', pattern, 'COUNT', count),
        timeoutMs,
      );
      if (keys.length > 0) {
        await withTimeout(active.client.unlink(...keys), timeoutMs);
      }
      if (nextCursor === '0') {
        return;
      }
      cursor = nextCursor;
    }
    logger.warn({ prefix, maxIterations: limit }, 'cache prefix invalidation hit scan limit');
  } catch (error) {
    logger.warn({ err: error, prefix }, 'cache prefix invalidation failed');
  }
}
