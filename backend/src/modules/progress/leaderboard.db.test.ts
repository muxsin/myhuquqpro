import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { insertAttempt, insertUser } from '../../../tests/helpers/db-fixtures.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import { ACCESS_COOKIE_NAME, DEV_JWT_ACCESS_SECRET } from '../../core/config/constants.js';
import { getRankForXp } from '../../core/config/ranks.js';
import { withTx } from '../../core/db/tx.js';
import { LEADERBOARD_TOP_CACHE_KEY } from './leaderboard.cache.js';
import { leaderboardResponseSchema } from './leaderboard.schema.js';
import { createRewardsService } from './rewards.service.js';

const t = useTestDb();

async function makeAccessCookie(userId: string): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role: 'user' },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

describe('GET /api/leaderboard (postgres)', () => {
  it('returns an empty list and null myPlace when no active users exist (no fake rows)', async () => {
    const { app } = buildTestApp({ db: t.handle });
    const res = await request(app).get('/api/leaderboard');
    expect(res.status).toBe(200);
    expect(leaderboardResponseSchema.parse(res.body)).toEqual({ items: [], myPlace: null });
  });

  it('orders top 10 by xp desc, createdAt asc, id asc, excludes blocked/deleted, and computes myPlace for 11th+', async () => {
    const baseTime = new Date('2026-01-01T00:00:00Z').getTime();
    await insertUser(t.db, { name: 'Blocked Top', xp: 99_999, blockedAt: new Date() });
    await insertUser(t.db, { name: 'Deleted Top', xp: 88_888, deletedAt: new Date() });

    const createdUsers = [];
    for (let i = 0; i < 9; i += 1) {
      createdUsers.push(
        await insertUser(t.db, {
          name: `User ${i + 1}`,
          xp: 1000 - i * 50,
          attemptsCount: i + 1,
          bestPercent: 80,
          createdAt: new Date(baseTime + i * 1_000),
        }),
      );
    }

    const tenthTied = await insertUser(t.db, {
      name: 'User 10 Tie Earlier',
      xp: 200,
      createdAt: new Date(baseTime + 20_000),
    });
    const eleventhTied = await insertUser(t.db, {
      name: 'User 11 Tie Later',
      xp: 200,
      createdAt: new Date(baseTime + 30_000),
    });
    const twelfth = await insertUser(t.db, {
      name: 'User 12',
      xp: 50,
      createdAt: new Date(baseTime + 40_000),
    });

    const redisClient = new FakeRedisClient();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const guestRes = await request(app).get('/api/leaderboard');
    expect(guestRes.status).toBe(200);
    const guestParsed = leaderboardResponseSchema.parse(guestRes.body);
    expect(guestParsed.items).toHaveLength(10);
    expect(guestParsed.myPlace).toBeNull();
    expect(guestParsed.items[0]).toMatchObject({
      position: 1,
      userId: createdUsers[0]!.id,
      xp: 1000,
      rank: getRankForXp(1000),
    });
    expect(guestParsed.items[9]).toMatchObject({
      position: 10,
      userId: tenthTied.id,
      xp: 200,
      rank: getRankForXp(200),
    });
    expect(
      guestParsed.items.some((r) => r.name.includes('Blocked') || r.name.includes('Deleted')),
    ).toBe(false);

    const tenthRes = await request(app)
      .get('/api/leaderboard')
      .set('Cookie', await makeAccessCookie(tenthTied.id));
    expect(leaderboardResponseSchema.parse(tenthRes.body).myPlace).toMatchObject({
      position: 10,
      userId: tenthTied.id,
    });

    const eleventhRes = await request(app)
      .get('/api/leaderboard')
      .set('Cookie', await makeAccessCookie(eleventhTied.id));
    expect(leaderboardResponseSchema.parse(eleventhRes.body).myPlace).toMatchObject({
      position: 11,
      userId: eleventhTied.id,
      xp: 200,
    });

    const twelfthRes = await request(app)
      .get('/api/leaderboard')
      .set('Cookie', await makeAccessCookie(twelfth.id));
    expect(leaderboardResponseSchema.parse(twelfthRes.body).myPlace).toMatchObject({
      position: 12,
      userId: twelfth.id,
      xp: 50,
      rank: getRankForXp(50),
    });
  });

  it('serves from Redis cache and refreshes after rewards invalidate cache', async () => {
    const alice = await insertUser(t.db, { name: 'Alice', xp: 100 });
    const bob = await insertUser(t.db, { name: 'Bob', xp: 200 });
    const redisClient = new FakeRedisClient();
    const { logger } = captureLogger();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const first = await request(app).get('/api/leaderboard');
    expect(leaderboardResponseSchema.parse(first.body).items.map((x) => x.userId)).toEqual([
      bob.id,
      alice.id,
    ]);
    expect(redisClient.values.has(LEADERBOARD_TOP_CACHE_KEY)).toBe(true);

    const attempt = await insertAttempt(t.db, {
      userId: alice.id,
      kind: 'practice',
      questionCount: 25,
    });
    const rewards = createRewardsService({
      redis: fakeRedisHandle(redisClient, true),
      logger,
    });
    const rewardRes = await withTx(t.db, (tx) =>
      rewards.awardAttemptRewards(tx, {
        attemptId: attempt.id,
        userId: alice.id,
        kind: 'practice',
        newCorrectCount: 15,
        percent: 90,
      }),
    );

    const staleHit = await request(app).get('/api/leaderboard');
    expect(leaderboardResponseSchema.parse(staleHit.body).items[0]!.userId).toBe(bob.id);

    await rewardRes.afterCommit?.();
    expect(redisClient.values.has(LEADERBOARD_TOP_CACHE_KEY)).toBe(false);

    const refreshed = await request(app).get('/api/leaderboard');
    const refreshedParsed = leaderboardResponseSchema.parse(refreshed.body);
    expect(refreshedParsed.items[0]).toMatchObject({
      position: 1,
      userId: alice.id,
      xp: 270,
      rank: getRankForXp(270),
    });
  });
});
