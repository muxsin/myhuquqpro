import { createCache } from '../../core/cache/cache.js';
import { CACHE_KEYS, CACHE_TTL } from '../../core/cache/keys.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { CACHE_OP_TIMEOUT_MS } from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import type { Logger } from '../../core/logger/logger.js';
import { findTopicsWithPracticeCount } from './topics.repository.js';
import { topicsResponseSchema } from './topics.schema.js';
import type { TopicsResponse } from './topics.schema.js';

export type TopicsServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number;
};

export type TopicsService = {
  listTopics: () => Promise<TopicsResponse>;
};

export function createTopicsService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: TopicsServiceDeps): TopicsService {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });

  return {
    async listTopics(): Promise<TopicsResponse> {
      return cache.getOrSet({
        key: CACHE_KEYS.topicsList,
        ttlSeconds: CACHE_TTL.topicsList,
        schema: topicsResponseSchema,
        fn: async () => ({ topics: await findTopicsWithPracticeCount(db) }),
      });
    },
  };
}
