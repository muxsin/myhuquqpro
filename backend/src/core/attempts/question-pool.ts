import { z } from 'zod';
import { createCache } from '../cache/cache.js';
import { CACHE_TTL, questionIdsCacheKey, questionTopicsCacheKey } from '../cache/keys.js';
import type { RedisHandle } from '../cache/redis.js';
import type { Question } from '../db/schema/content.js';
import type { Logger } from '../logger/logger.js';

export type QuestionPoolItem = {
  id: string;
  type: Question['type'];
};

export type TopicQuestionPoolItem = QuestionPoolItem & {
  topicId: string | null;
};

const questionPoolItemSchema = z
  .object({
    id: z.string().min(1),
    type: z.enum(['mcq', 'open']),
  })
  .strict();

export const questionPoolSchema = z.array(questionPoolItemSchema);

export const topicQuestionPoolSchema = z.array(
  questionPoolItemSchema.extend({ topicId: z.string().min(1).nullable() }),
);

export type QuestionPoolCacheDeps = {
  redis?: RedisHandle | null | undefined;
  logger?: Logger | undefined;
  cacheTimeoutMs?: number | undefined;
};

export function loadCachedQuestionPool(options: {
  deps: QuestionPoolCacheDeps;
  topicId: string;
  bank: string;
  loadFromDb: () => Promise<QuestionPoolItem[]>;
}): Promise<QuestionPoolItem[]> {
  const { deps, topicId, bank, loadFromDb } = options;
  return loadCachedPool({
    deps,
    key: questionIdsCacheKey(topicId, bank),
    schema: questionPoolSchema,
    loadFromDb,
  });
}

export function loadCachedTopicQuestionPool(options: {
  deps: QuestionPoolCacheDeps;
  bank: string;
  loadFromDb: () => Promise<TopicQuestionPoolItem[]>;
}): Promise<TopicQuestionPoolItem[]> {
  const { deps, bank, loadFromDb } = options;
  return loadCachedPool({
    deps,
    key: questionTopicsCacheKey(bank),
    schema: topicQuestionPoolSchema,
    loadFromDb,
  });
}

async function loadCachedPool<T extends QuestionPoolItem>(options: {
  deps: QuestionPoolCacheDeps;
  key: string;
  schema: z.ZodType<T[]>;
  loadFromDb: () => Promise<T[]>;
}): Promise<T[]> {
  const { deps, key, schema, loadFromDb } = options;
  if (!deps.redis || !deps.logger) {
    return loadFromDb();
  }
  const cache = createCache({
    redis: deps.redis,
    logger: deps.logger,
    timeoutMs: deps.cacheTimeoutMs,
  });
  return cache.getOrSet({
    key,
    ttlSeconds: CACHE_TTL.questionIds,
    schema,
    fn: loadFromDb,
    shouldCache: (items) => items.length > 0,
  });
}
