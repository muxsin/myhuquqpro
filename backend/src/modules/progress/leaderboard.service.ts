import type { AuthUser } from '../../core/auth/active-user.js';
import { createCache } from '../../core/cache/cache.js';
import { CACHE_KEYS, CACHE_TTL } from '../../core/cache/keys.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { CACHE_OP_TIMEOUT_MS, LEADERBOARD_TOP_LIMIT } from '../../core/config/constants.js';
import { getRankForXp } from '../../core/config/ranks.js';
import type { RootDatabase } from '../../core/db/tx.js';
import type { Logger } from '../../core/logger/logger.js';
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
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });

  async function loadTopEntries(): Promise<LeaderboardEntry[]> {
    return cache.getOrSet({
      key: CACHE_KEYS.leaderboardTop10,
      ttlSeconds: CACHE_TTL.leaderboardTop10,
      schema: leaderboardTopListSchema,
      fn: async () => {
        const rows = await findTopLeaderboardUsers(db, LEADERBOARD_TOP_LIMIT);
        return rows.map((row, index) => toLeaderboardEntry(row, index + 1));
      },
    });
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
