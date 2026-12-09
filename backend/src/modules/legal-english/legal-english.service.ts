import { createCache } from '../../core/cache/cache.js';
import { CACHE_KEYS, CACHE_TTL } from '../../core/cache/keys.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { CACHE_OP_TIMEOUT_MS } from '../../core/config/constants.js';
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
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });
  await cache.invalidateKey(CACHE_KEYS.legalEnglishAll);
}

export function createLegalEnglishService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: LegalEnglishServiceDeps): LegalEnglishService {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });

  async function loadAll(): Promise<LegalEnglishResponse> {
    return cache.getOrSet({
      key: CACHE_KEYS.legalEnglishAll,
      ttlSeconds: CACHE_TTL.content,
      schema: legalEnglishResponseSchema,
      fn: async () => {
        const [terms, collocations] = await Promise.all([
          findAllLegalTerms(db),
          findAllCollocations(db),
        ]);
        return { terms, collocations };
      },
    });
  }

  return {
    async listAll(query: ListLegalEnglishQuery): Promise<LegalEnglishResponse> {
      const all = await loadAll();
      const terms = query.size !== undefined ? all.terms.slice(0, query.size) : all.terms;
      return { terms, collocations: all.collocations };
    },
  };
}
