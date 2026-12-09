import { createCache } from '../../core/cache/cache.js';
import { CACHE_KEYS, CACHE_TTL } from '../../core/cache/keys.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { CACHE_OP_TIMEOUT_MS } from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import type { Logger } from '../../core/logger/logger.js';
import { findAllCheatsheetItems } from './cheatsheets.repository.js';
import { cheatsheetResponseSchema } from './cheatsheets.schema.js';
import type { CheatsheetResponse, ListCheatsheetQuery } from './cheatsheets.schema.js';

export type CheatsheetsServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number;
};

export type InvalidateCheatsheetCacheDeps = {
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number;
};

export type CheatsheetsService = {
  listItems: (query: ListCheatsheetQuery) => Promise<CheatsheetResponse>;
};

export async function invalidateCheatsheetCache({
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: InvalidateCheatsheetCacheDeps): Promise<void> {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });
  await cache.invalidateKey(CACHE_KEYS.cheatsheetAll);
}

export function createCheatsheetsService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: CheatsheetsServiceDeps): CheatsheetsService {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });

  async function loadAllItems(): Promise<CheatsheetResponse> {
    return cache.getOrSet({
      key: CACHE_KEYS.cheatsheetAll,
      ttlSeconds: CACHE_TTL.content,
      schema: cheatsheetResponseSchema,
      fn: async () => ({ items: await findAllCheatsheetItems(db) }),
    });
  }

  return {
    async listItems(query: ListCheatsheetQuery): Promise<CheatsheetResponse> {
      const all = await loadAllItems();
      const items = query.size !== undefined ? all.items.slice(0, query.size) : all.items;
      return { items };
    },
  };
}
