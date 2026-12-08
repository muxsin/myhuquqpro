import { invalidateCache, readJsonCache, writeJsonCache } from '../../core/cache/json-cache.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  CACHE_OP_TIMEOUT_MS,
  CHEATSHEET_CACHE_KEY,
  CONTENT_CACHE_TTL_SECONDS,
} from '../../core/config/constants.js';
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
  await invalidateCache({
    redis,
    logger,
    key: CHEATSHEET_CACHE_KEY,
    timeoutMs: cacheTimeoutMs,
  });
}

export function createCheatsheetsService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: CheatsheetsServiceDeps): CheatsheetsService {
  async function loadAllItems(): Promise<CheatsheetResponse> {
    const cached = await readJsonCache({
      redis,
      logger,
      key: CHEATSHEET_CACHE_KEY,
      schema: cheatsheetResponseSchema,
      timeoutMs: cacheTimeoutMs,
    });
    if (cached) return cached;

    const rows = await findAllCheatsheetItems(db);
    const response: CheatsheetResponse = { items: rows };

    await writeJsonCache({
      redis,
      logger,
      key: CHEATSHEET_CACHE_KEY,
      value: response,
      ttlSeconds: CONTENT_CACHE_TTL_SECONDS,
      timeoutMs: cacheTimeoutMs,
    });

    return response;
  }

  return {
    async listItems(query: ListCheatsheetQuery): Promise<CheatsheetResponse> {
      const all = await loadAllItems();
      const items = query.size !== undefined ? all.items.slice(0, query.size) : all.items;
      return { items };
    },
  };
}
