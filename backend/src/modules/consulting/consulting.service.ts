import { invalidateCache, readJsonCache, writeJsonCache } from '../../core/cache/json-cache.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  CACHE_OP_TIMEOUT_MS,
  CONSULTING_CACHE_KEY,
  CONTENT_CACHE_TTL_SECONDS,
  LAWS_CACHE_KEY,
} from '../../core/config/constants.js';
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
  await invalidateCache({
    redis,
    logger,
    key: CONSULTING_CACHE_KEY,
    timeoutMs: cacheTimeoutMs,
  });
}

export async function invalidateLawsCache({
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: InvalidateConsultingCacheDeps): Promise<void> {
  await invalidateCache({
    redis,
    logger,
    key: LAWS_CACHE_KEY,
    timeoutMs: cacheTimeoutMs,
  });
}

export function createConsultingService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: ConsultingServiceDeps): ConsultingService {
  async function loadAllCases(): Promise<ConsultingResponse> {
    const cached = await readJsonCache({
      redis,
      logger,
      key: CONSULTING_CACHE_KEY,
      schema: consultingResponseSchema,
      timeoutMs: cacheTimeoutMs,
    });
    if (cached) return cached;

    const rows = await findAllConsultingCases(db);
    const response: ConsultingResponse = { cases: rows };

    await writeJsonCache({
      redis,
      logger,
      key: CONSULTING_CACHE_KEY,
      value: response,
      ttlSeconds: CONTENT_CACHE_TTL_SECONDS,
      timeoutMs: cacheTimeoutMs,
    });

    return response;
  }

  async function loadAllLaws(): Promise<LawsResponse> {
    const cached = await readJsonCache({
      redis,
      logger,
      key: LAWS_CACHE_KEY,
      schema: lawsResponseSchema,
      timeoutMs: cacheTimeoutMs,
    });
    if (cached) return cached;

    const rows = await findAllLaws(db);
    const response: LawsResponse = { items: rows };

    await writeJsonCache({
      redis,
      logger,
      key: LAWS_CACHE_KEY,
      value: response,
      ttlSeconds: CONTENT_CACHE_TTL_SECONDS,
      timeoutMs: cacheTimeoutMs,
    });

    return response;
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
