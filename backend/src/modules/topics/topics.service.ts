import { readJsonCache, writeJsonCache } from '../../core/cache/json-cache.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  CACHE_OP_TIMEOUT_MS,
  TOPICS_CACHE_KEY,
  TOPICS_CACHE_TTL_SECONDS,
} from '../../core/config/constants.js';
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
  return {
    async listTopics(): Promise<TopicsResponse> {
      const cached = await readJsonCache({
        redis,
        logger,
        key: TOPICS_CACHE_KEY,
        schema: topicsResponseSchema,
        timeoutMs: cacheTimeoutMs,
      });
      if (cached) return cached;

      const rows = await findTopicsWithPracticeCount(db);
      const response: TopicsResponse = { topics: rows };

      await writeJsonCache({
        redis,
        logger,
        key: TOPICS_CACHE_KEY,
        value: response,
        ttlSeconds: TOPICS_CACHE_TTL_SECONDS,
        timeoutMs: cacheTimeoutMs,
      });

      return response;
    },
  };
}
