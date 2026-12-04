import { and, asc, count, desc, eq, gt, isNull, lt, or } from 'drizzle-orm';
import { LEADERBOARD_TOP_LIMIT } from '../../core/config/constants.js';
import { users } from '../../core/db/schema/accounts.js';
import type { Executor } from '../../core/db/tx.js';

export type LeaderboardUserRow = {
  id: string;
  name: string;
  xp: number;
  attemptsCount: number;
  bestPercent: number | null;
  createdAt: Date;
};

const LEADERBOARD_USER_COLUMNS = {
  id: users.id,
  name: users.name,
  xp: users.xp,
  attemptsCount: users.attemptsCount,
  bestPercent: users.bestPercent,
  createdAt: users.createdAt,
};

export async function findTopLeaderboardUsers(
  executor: Executor,
  limit = LEADERBOARD_TOP_LIMIT,
): Promise<LeaderboardUserRow[]> {
  return executor
    .select(LEADERBOARD_USER_COLUMNS)
    .from(users)
    .where(and(isNull(users.deletedAt), isNull(users.blockedAt)))
    .orderBy(desc(users.xp), asc(users.createdAt), asc(users.id))
    .limit(limit);
}

export async function findActiveUserForRank(
  executor: Executor,
  userId: string,
): Promise<LeaderboardUserRow | undefined> {
  const [row] = await executor
    .select(LEADERBOARD_USER_COLUMNS)
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt), isNull(users.blockedAt)));
  return row;
}

export async function countUsersAheadOf(
  executor: Executor,
  target: Pick<LeaderboardUserRow, 'id' | 'xp' | 'createdAt'>,
): Promise<number> {
  const [row] = await executor
    .select({ total: count() })
    .from(users)
    .where(
      and(
        isNull(users.deletedAt),
        isNull(users.blockedAt),
        or(
          gt(users.xp, target.xp),
          and(
            eq(users.xp, target.xp),
            or(
              lt(users.createdAt, target.createdAt),
              and(eq(users.createdAt, target.createdAt), lt(users.id, target.id)),
            ),
          ),
        ),
      ),
    );
  return row?.total ?? 0;
}
