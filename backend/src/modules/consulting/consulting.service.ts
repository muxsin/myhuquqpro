import { createCache } from '../../core/cache/cache.js';
import { CACHE_KEYS, CACHE_TTL } from '../../core/cache/keys.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { CACHE_OP_TIMEOUT_MS } from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import type { Logger } from '../../core/logger/logger.js';
import { findAllConsultingCases, findAllLaws } from './consulting.repository.js';
import { consultingResponseSchema, lawsResponseSchema } from './consulting.schema.js';
import type { ConsultingResponse, LawsResponse, ListConsultingQuery } from './consulting.schema.js';

export type ConsultingServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number;
};

export type InvalidateConsultingCacheDeps = {
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number;
};

export type ConsultingService = {
  listCases: (query: ListConsultingQuery) => Promise<ConsultingResponse>;
  listLaws: (query: ListConsultingQuery) => Promise<LawsResponse>;
};

export async function invalidateConsultingCache({
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: InvalidateConsultingCacheDeps): Promise<void> {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });
  await cache.invalidateKey(CACHE_KEYS.consultingAll);
}

export async function invalidateLawsCache({
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: InvalidateConsultingCacheDeps): Promise<void> {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });
  await cache.invalidateKey(CACHE_KEYS.lawsAll);
}

export function createConsultingService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: ConsultingServiceDeps): ConsultingService {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });

  async function loadAllCases(): Promise<ConsultingResponse> {
    return cache.getOrSet({
      key: CACHE_KEYS.consultingAll,
      ttlSeconds: CACHE_TTL.content,
      schema: consultingResponseSchema,
      fn: async () => ({ cases: await findAllConsultingCases(db) }),
    });
  }

  async function loadAllLaws(): Promise<LawsResponse> {
    return cache.getOrSet({
      key: CACHE_KEYS.lawsAll,
      ttlSeconds: CACHE_TTL.content,
      schema: lawsResponseSchema,
      fn: async () => ({ items: await findAllLaws(db) }),
    });
  }

  return {
    async listCases(query: ListConsultingQuery): Promise<ConsultingResponse> {
      const all = await loadAllCases();
      const cases = query.size !== undefined ? all.cases.slice(0, query.size) : all.cases;
      return { cases };
    },

    async listLaws(query: ListConsultingQuery): Promise<LawsResponse> {
      const all = await loadAllLaws();
      const items = query.size !== undefined ? all.items.slice(0, query.size) : all.items;
      return { items };
    },
  };
}
