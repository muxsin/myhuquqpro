import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { insertAttempt, insertUser } from '../../../tests/helpers/db-fixtures.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { users } from '../../core/db/schema/accounts.js';
import { ledger } from '../../core/db/schema/activity.js';
import { withTx } from '../../core/db/tx.js';
import { LEADERBOARD_TOP_CACHE_KEY } from './leaderboard.cache.js';
import { createRewardsService } from './rewards.service.js';

const t = useTestDb();

function makeService(redisClient?: FakeRedisClient) {
  const { logger } = captureLogger();
  return createRewardsService({
    redis: redisClient ? fakeRedisHandle(redisClient, true) : null,
    logger,
  });
}

describe('rewards.service (postgres)', () => {
  it('awards +80 coins and +80 XP for 20/25 (80%) with 6 new correct, writes 1 ledger row, and invalidates leaderboard cache', async () => {
    const user = await insertUser(t.db, { coins: 100, xp: 150 });
    const attempt = await insertAttempt(t.db, {
      userId: user.id,
      kind: 'practice',
      questionCount: 25,
    });
    const client = new FakeRedisClient();
    client.values.set(LEADERBOARD_TOP_CACHE_KEY, '[]');
    const rewards = makeService(client);

    const result = await withTx(t.db, (tx) =>
      rewards.awardAttemptRewards(tx, {
        attemptId: attempt.id,
        userId: user.id,
        kind: 'practice',
        newCorrectCount: 6,
        percent: 80,
      }),
    );

    expect(result.coinsAwarded).toBe(80);
    expect(result.xpAwarded).toBe(80);
    expect(client.values.has(LEADERBOARD_TOP_CACHE_KEY)).toBe(true);
    await result.afterCommit?.();
    expect(client.values.has(LEADERBOARD_TOP_CACHE_KEY)).toBe(false);

    const [updated] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(updated).toMatchObject({
      coins: 180,
      xp: 230,
      attemptsCount: 1,
      bestPercent: 80,
      bestGrade: 'A',
    });

    const ledgerRows = await t.db.select().from(ledger).where(eq(ledger.userId, user.id));
    expect(ledgerRows).toHaveLength(1);
    expect(ledgerRows[0]).toMatchObject({
      userId: user.id,
      coinsDelta: 80,
      xpDelta: 80,
      reason: 'quiz_reward',
      refId: attempt.id,
    });
  });

  it('enforces exact bonus boundaries (80% & >= 5 new) and gives +0 with no ledger row on repeat', async () => {
    const user = await insertUser(t.db);
    const a1 = await insertAttempt(t.db, { userId: user.id, kind: 'demo', questionCount: 25 });
    const a2 = await insertAttempt(t.db, { userId: user.id, kind: 'demo', questionCount: 25 });
    const a3 = await insertAttempt(t.db, { userId: user.id, kind: 'demo', questionCount: 25 });
    const a4 = await insertAttempt(t.db, { userId: user.id, kind: 'demo', questionCount: 25 });
    const client = new FakeRedisClient();
    client.values.set(LEADERBOARD_TOP_CACHE_KEY, '[]');
    const rewards = makeService(client);

    const exactBoundary = await withTx(t.db, (tx) =>
      rewards.awardAttemptRewards(tx, {
        attemptId: a1.id,
        userId: user.id,
        kind: 'demo',
        newCorrectCount: 5,
        percent: 80,
      }),
    );
    expect(exactBoundary.coinsAwarded).toBe(70);

    const belowPercent = await withTx(t.db, (tx) =>
      rewards.awardAttemptRewards(tx, {
        attemptId: a2.id,
        userId: user.id,
        kind: 'demo',
        newCorrectCount: 5,
        percent: 79,
      }),
    );
    expect(belowPercent.coinsAwarded).toBe(50);

    const belowNew = await withTx(t.db, (tx) =>
      rewards.awardAttemptRewards(tx, {
        attemptId: a3.id,
        userId: user.id,
        kind: 'demo',
        newCorrectCount: 4,
        percent: 80,
      }),
    );
    expect(belowNew.coinsAwarded).toBe(40);

    const repeat = await withTx(t.db, (tx) =>
      rewards.awardAttemptRewards(tx, {
        attemptId: a4.id,
        userId: user.id,
        kind: 'demo',
        newCorrectCount: 0,
        percent: 100,
      }),
    );
    expect(repeat.coinsAwarded).toBe(0);
    expect(repeat.xpAwarded).toBe(0);
    expect(repeat.afterCommit).toBeUndefined();
    expect(client.values.has(LEADERBOARD_TOP_CACHE_KEY)).toBe(true);

    const [updated] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(updated).toMatchObject({
      coins: 160,
      xp: 160,
      attemptsCount: 4,
      bestPercent: 100,
      bestGrade: 'A+',
    });
    expect(await t.db.select().from(ledger).where(eq(ledger.userId, user.id))).toHaveLength(3);
  });

  it('updates bestPercent/bestGrade only for BEST_SCORE_KINDS and never lowers it', async () => {
    const user = await insertUser(t.db);
    const notebook = await insertAttempt(t.db, { userId: user.id, kind: 'notebook' });
    const duel = await insertAttempt(t.db, { userId: user.id, kind: 'duel' });
    const legalEn = await insertAttempt(t.db, { userId: user.id, kind: 'legal_en' });
    const exam = await insertAttempt(t.db, { userId: user.id, kind: 'exam' });
    const practice = await insertAttempt(t.db, { userId: user.id, kind: 'practice' });
    const rewards = makeService();

    for (const [attemptId, kind] of [
      [notebook.id, 'notebook'],
      [duel.id, 'duel'],
      [legalEn.id, 'legal_en'],
    ] as const) {
      await withTx(t.db, (tx) =>
        rewards.awardAttemptRewards(tx, {
          attemptId,
          userId: user.id,
          kind,
          newCorrectCount: 2,
          percent: 100,
        }),
      );
    }

    let [current] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(current!.attemptsCount).toBe(3);
    expect(current!.bestPercent).toBeNull();
    expect(current!.bestGrade).toBeNull();

    await withTx(t.db, (tx) =>
      rewards.awardAttemptRewards(tx, {
        attemptId: exam.id,
        userId: user.id,
        kind: 'exam',
        newCorrectCount: 1,
        percent: 85,
      }),
    );
    await withTx(t.db, (tx) =>
      rewards.awardAttemptRewards(tx, {
        attemptId: practice.id,
        userId: user.id,
        kind: 'practice',
        newCorrectCount: 1,
        percent: 45,
      }),
    );

    [current] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(current!.attemptsCount).toBe(5);
    expect(current!.bestPercent).toBe(85);
    expect(current!.bestGrade).toBe('A');
  });

  it('is idempotent on replay and concurrent calls for the same attempt', async () => {
    const user = await insertUser(t.db);
    const attempt = await insertAttempt(t.db, {
      userId: user.id,
      kind: 'practice',
      questionCount: 25,
    });
    const rewards = makeService();
    const payload = {
      attemptId: attempt.id,
      userId: user.id,
      kind: 'practice' as const,
      newCorrectCount: 6,
      percent: 80,
    };

    const [r1, r2] = await Promise.all([
      withTx(t.db, (tx) => rewards.awardAttemptRewards(tx, payload)),
      withTx(t.db, (tx) => rewards.awardAttemptRewards(tx, payload)),
    ]);

    const awarded = [r1.coinsAwarded, r2.coinsAwarded].sort((a, b) => a - b);
    expect(awarded).toEqual([0, 80]);

    const replay = await withTx(t.db, (tx) => rewards.awardAttemptRewards(tx, payload));
    expect(replay).toEqual({ coinsAwarded: 0, xpAwarded: 0 });

    const [updated] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(updated).toMatchObject({ coins: 80, xp: 80, attemptsCount: 1 });
    expect(await t.db.select().from(ledger).where(eq(ledger.userId, user.id))).toHaveLength(1);
  });

  it('rolls back ledger and user stats when the transaction fails', async () => {
    const user = await insertUser(t.db, { coins: 10, xp: 10 });
    const attempt = await insertAttempt(t.db, { userId: user.id, kind: 'practice' });
    const rewards = makeService();

    await expect(
      withTx(t.db, async (tx) => {
        await rewards.awardAttemptRewards(tx, {
          attemptId: attempt.id,
          userId: user.id,
          kind: 'practice',
          newCorrectCount: 6,
          percent: 80,
        });
        throw new Error('forced rollback');
      }),
    ).rejects.toThrow('forced rollback');

    const [after] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(after).toMatchObject({
      coins: 10,
      xp: 10,
      attemptsCount: 0,
      bestPercent: null,
      bestGrade: null,
    });
    expect(await t.db.select().from(ledger)).toHaveLength(0);
  });

  it('throws NOT_FOUND when the user does not exist', async () => {
    const rewards = makeService();
    await expect(
      withTx(t.db, (tx) =>
        rewards.awardAttemptRewards(tx, {
          attemptId: randomUUID(),
          userId: randomUUID(),
          kind: 'practice',
          newCorrectCount: 1,
          percent: 50,
        }),
      ),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
