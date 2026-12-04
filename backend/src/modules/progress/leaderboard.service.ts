import type { AuthUser } from '../../core/auth/active-user.js';
import { readJsonCache, writeJsonCache } from '../../core/cache/json-cache.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  CACHE_OP_TIMEOUT_MS,
  LEADERBOARD_CACHE_TTL_SECONDS,
  LEADERBOARD_TOP_LIMIT,
} from '../../core/config/constants.js';
import { getRankForXp } from '../../core/config/ranks.js';
import type { RootDatabase } from '../../core/db/tx.js';
import type { Logger } from '../../core/logger/logger.js';
import { leaderboardTopCacheKey } from './leaderboard.cache.js';
import {
  countUsersAheadOf,
  findActiveUserForRank,
  findTopLeaderboardUsers,
} from './leaderboard.repository.js';
import type { LeaderboardUserRow } from './leaderboard.repository.js';
import { leaderboardTopListSchema } from './leaderboard.schema.js';
import type { LeaderboardEntry, LeaderboardResponse } from './leaderboard.schema.js';

export type LeaderboardServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number;
};

export type LeaderboardService = {
  getLeaderboard: (user: AuthUser | null) => Promise<LeaderboardResponse>;
};

function toLeaderboardEntry(row: LeaderboardUserRow, position: number): LeaderboardEntry {
  return {
    position,
    userId: row.id,
    name: row.name,
    xp: row.xp,
    rank: getRankForXp(row.xp),
    attemptsCount: row.attemptsCount,
    bestPercent: row.bestPercent,
  };
}

export function createLeaderboardService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: LeaderboardServiceDeps): LeaderboardService {
  const cacheKey = leaderboardTopCacheKey();

  async function loadTopEntries(): Promise<LeaderboardEntry[]> {
    const cached = await readJsonCache({
      redis,
      logger,
      key: cacheKey,
      schema: leaderboardTopListSchema,
      timeoutMs: cacheTimeoutMs,
    });
    if (cached) return cached;

    const rows = await findTopLeaderboardUsers(db, LEADERBOARD_TOP_LIMIT);
    const items = rows.map((row, index) => toLeaderboardEntry(row, index + 1));
    await writeJsonCache({
      redis,
      logger,
      key: cacheKey,
      value: items,
      ttlSeconds: LEADERBOARD_CACHE_TTL_SECONDS,
      timeoutMs: cacheTimeoutMs,
    });
    return items;
  }

  return {
    async getLeaderboard(user: AuthUser | null): Promise<LeaderboardResponse> {
      const items = await loadTopEntries();
      if (!user) {
        return { items, myPlace: null };
      }

      const inTop = items.find((entry) => entry.userId === user.id);
      if (inTop) {
        return { items, myPlace: inTop };
      }

      const currentUser = await findActiveUserForRank(db, user.id);
      if (!currentUser) {
        return { items, myPlace: null };
      }

      const aheadCount = await countUsersAheadOf(db, currentUser);
      return {
        items,
        myPlace: toLeaderboardEntry(currentUser, aheadCount + 1),
      };
    },
  };
}
