import { invalidateCache, readJsonCache, writeJsonCache } from '../../core/cache/json-cache.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  CACHE_OP_TIMEOUT_MS,
  CONTENT_CACHE_TTL_SECONDS,
  LEGAL_ENGLISH_CACHE_KEY,
} from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import type { Logger } from '../../core/logger/logger.js';
import { findAllCollocations, findAllLegalTerms } from './legal-english.repository.js';
import { legalEnglishResponseSchema } from './legal-english.schema.js';
import type { LegalEnglishResponse, ListLegalEnglishQuery } from './legal-english.schema.js';

export type LegalEnglishServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number;
};

export type InvalidateLegalEnglishCacheDeps = {
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number;
};

export type LegalEnglishService = {
  listAll: (query: ListLegalEnglishQuery) => Promise<LegalEnglishResponse>;
};

export async function invalidateLegalEnglishCache({
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: InvalidateLegalEnglishCacheDeps): Promise<void> {
  await invalidateCache({
    redis,
    logger,
    key: LEGAL_ENGLISH_CACHE_KEY,
    timeoutMs: cacheTimeoutMs,
  });
}

export function createLegalEnglishService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: LegalEnglishServiceDeps): LegalEnglishService {
  async function loadAll(): Promise<LegalEnglishResponse> {
    const cached = await readJsonCache({
      redis,
      logger,
      key: LEGAL_ENGLISH_CACHE_KEY,
      schema: legalEnglishResponseSchema,
      timeoutMs: cacheTimeoutMs,
    });
    if (cached) return cached;

    const [terms, collocations] = await Promise.all([
      findAllLegalTerms(db),
      findAllCollocations(db),
    ]);
    const response: LegalEnglishResponse = { terms, collocations };

    await writeJsonCache({
      redis,
      logger,
      key: LEGAL_ENGLISH_CACHE_KEY,
      value: response,
      ttlSeconds: CONTENT_CACHE_TTL_SECONDS,
      timeoutMs: cacheTimeoutMs,
    });

    return response;
  }

  return {
    async listAll(query: ListLegalEnglishQuery): Promise<LegalEnglishResponse> {
      const all = await loadAll();
      const terms = query.size !== undefined ? all.terms.slice(0, query.size) : all.terms;
      return { terms, collocations: all.collocations };
    },
  };
}
