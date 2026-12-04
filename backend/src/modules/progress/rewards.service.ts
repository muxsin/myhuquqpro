import { and, eq, isNull, sql } from 'drizzle-orm';
import type {
  AttemptKind,
  AttemptRewardInput,
  AttemptRewardsHook,
  AttemptRewardsResult,
} from '../../core/attempts/policy.js';
import { computeGrade } from '../../core/attempts/policy.js';
import { invalidateCache } from '../../core/cache/json-cache.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  BEST_SCORE_KINDS,
  CACHE_OP_TIMEOUT_MS,
  REWARD_BONUS,
  REWARD_BONUS_MIN_NEW,
  REWARD_BONUS_MIN_PERCENT,
  REWARD_PER_NEW,
} from '../../core/config/constants.js';
import { users } from '../../core/db/schema/accounts.js';
import { ledger } from '../../core/db/schema/activity.js';
import type { Tx } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import type { Logger } from '../../core/logger/logger.js';
import { leaderboardTopCacheKey } from './leaderboard.cache.js';

export type RewardsServiceDeps = {
  redis: RedisHandle | null;
  logger: Logger;
};

export type RewardsService = AttemptRewardsHook;

const BEST_SCORE_KIND_SET: ReadonlySet<AttemptKind> = new Set(BEST_SCORE_KINDS);

export function createRewardsService({ redis, logger }: RewardsServiceDeps): RewardsService {
  return {
    async awardAttemptRewards(tx: Tx, ctx: AttemptRewardInput): Promise<AttemptRewardsResult> {
      const safeNewCorrect = Math.max(0, Math.floor(ctx.newCorrectCount));
      const safePercent = Math.max(0, Math.min(100, Math.round(ctx.percent)));
      const bonus =
        safePercent >= REWARD_BONUS_MIN_PERCENT && safeNewCorrect >= REWARD_BONUS_MIN_NEW
          ? REWARD_BONUS
          : 0;
      const coinsAwarded = safeNewCorrect * REWARD_PER_NEW + bonus;
      const xpAwarded = coinsAwarded;

      const [user] = await tx
        .select({
          id: users.id,
          bestPercent: users.bestPercent,
        })
        .from(users)
        .where(and(eq(users.id, ctx.userId), isNull(users.deletedAt)))
        .for('update');

      if (!user) {
        throw new AppError('NOT_FOUND', 'User not found');
      }

      if (coinsAwarded > 0) {
        const inserted = await tx
          .insert(ledger)
          .values({
            userId: ctx.userId,
            coinsDelta: coinsAwarded,
            xpDelta: xpAwarded,
            reason: 'quiz_reward',
            refId: ctx.attemptId,
          })
          .onConflictDoNothing({
            target: [ledger.userId, ledger.reason, ledger.refId],
          })
          .returning({ id: ledger.id });

        if (inserted.length === 0) {
          return { coinsAwarded: 0, xpAwarded: 0 };
        }
      }

      const shouldUpdateBest =
        BEST_SCORE_KIND_SET.has(ctx.kind) && safePercent > (user.bestPercent ?? -1);

      await tx
        .update(users)
        .set({
          ...(coinsAwarded > 0
            ? {
                coins: sql`${users.coins} + ${coinsAwarded}`,
                xp: sql`${users.xp} + ${xpAwarded}`,
              }
            : {}),
          attemptsCount: sql`${users.attemptsCount} + 1`,
          ...(shouldUpdateBest
            ? {
                bestPercent: safePercent,
                bestGrade: computeGrade(safePercent),
              }
            : {}),
        })
        .where(eq(users.id, ctx.userId));

      return {
        coinsAwarded,
        xpAwarded,
        ...(xpAwarded > 0
          ? {
              afterCommit: async () => {
                await invalidateCache({
                  redis,
                  logger,
                  key: leaderboardTopCacheKey(),
                  timeoutMs: CACHE_OP_TIMEOUT_MS,
                });
              },
            }
          : {}),
      };
    },
  };
}
