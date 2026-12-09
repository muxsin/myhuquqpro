import { z } from 'zod';
import { createCache } from '../cache/cache.js';
import { CACHE_TTL, questionIdsCacheKey } from '../cache/keys.js';
import type { RedisHandle } from '../cache/redis.js';
import type { Question } from '../db/schema/content.js';
import type { Logger } from '../logger/logger.js';

export type QuestionPoolItem = {
  id: string;
  type: Question['type'];
};

export const questionPoolSchema = z.array(
  z
    .object({
      id: z.string().min(1),
      type: z.enum(['mcq', 'open']),
    })
    .strict(),
);

export type QuestionPoolCacheDeps = {
  redis?: RedisHandle | null | undefined;
  logger?: Logger | undefined;
  cacheTimeoutMs?: number | undefined;
};

export async function loadCachedQuestionPool(options: {
  deps: QuestionPoolCacheDeps;
  topicId: string;
  bank: string;
  loadFromDb: () => Promise<QuestionPoolItem[]>;
}): Promise<QuestionPoolItem[]> {
  const { deps, topicId, bank, loadFromDb } = options;
  if (!deps.redis || !deps.logger) {
    return loadFromDb();
  }
  const cache = createCache({
    redis: deps.redis,
    logger: deps.logger,
    timeoutMs: deps.cacheTimeoutMs,
  });
  return cache.getOrSet({
    key: questionIdsCacheKey(topicId, bank),
    ttlSeconds: CACHE_TTL.questionIds,
    schema: questionPoolSchema,
    fn: loadFromDb,
    shouldCache: (items) => items.length > 0,
  });
}
