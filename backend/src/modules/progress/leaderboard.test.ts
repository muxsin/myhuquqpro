import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import type { AuthUser } from '../../core/auth/active-user.js';
import { LEADERBOARD_CACHE_TTL_SECONDS } from '../../core/config/constants.js';
import { getRankForXp } from '../../core/config/ranks.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { LEADERBOARD_TOP_CACHE_KEY } from './leaderboard.cache.js';
import { leaderboardResponseSchema } from './leaderboard.schema.js';
import { createLeaderboardService } from './leaderboard.service.js';

function makeAuthUser(id = randomUUID()): AuthUser {
  return {
    id,
    email: 'user@example.uz',
    name: 'Test User',
    role: 'user',
    isOwner: false,
    locale: 'uz',
    proUntil: null,
    coins: 0,
    xp: 350,
    attemptsCount: 2,
    bestPercent: 80,
    bestGrade: 'A',
  };
}

function makeSelectChain(rowsSequence: unknown[][]) {
  let callIndex = 0;
  const select = vi.fn(() => {
    const rows = rowsSequence[callIndex] ?? [];
    callIndex += 1;
    const result = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue(rows),
      then: (resolve: (value: unknown[]) => unknown) => Promise.resolve(rows).then(resolve),
    };
    return result;
  });
  return { select } as unknown as RootDatabase;
}

describe('leaderboard service (unit)', () => {
  it('returns cached top 10 on Redis hit without querying Postgres', async () => {
    const client = new FakeRedisClient();
    const userId = randomUUID();
    const cached = [
      {
        position: 1,
        userId,
        name: 'Top User',
        xp: 1200,
        rank: getRankForXp(1200),
        attemptsCount: 5,
        bestPercent: 92,
      },
    ];
    client.values.set(LEADERBOARD_TOP_CACHE_KEY, JSON.stringify(cached));

    const db = makeSelectChain([]);
    const { logger } = captureLogger();
    const service = createLeaderboardService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.getLeaderboard(makeAuthUser(userId));
    expect(result).toEqual({ items: cached, myPlace: cached[0] });
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).not.toHaveBeenCalled();
    expect(client.calls).toEqual([`get:${LEADERBOARD_TOP_CACHE_KEY}`]);
  });

  it('populates Redis cache on miss with 30s TTL and computes myPlace via count query', async () => {
    const topId = randomUUID();
    const meId = randomUUID();
    const now = new Date('2026-01-01T00:00:00Z');
    const db = makeSelectChain([
      [{ id: topId, name: 'Top', xp: 2000, attemptsCount: 4, bestPercent: 95, createdAt: now }],
      [{ id: meId, name: 'Me', xp: 100, attemptsCount: 1, bestPercent: 60, createdAt: now }],
      [{ total: 10 }],
    ]);
    const client = new FakeRedisClient();
    const { logger } = captureLogger();
    const service = createLeaderboardService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.getLeaderboard(makeAuthUser(meId));
    expect(result.items).toHaveLength(1);
    expect(result.myPlace).toEqual({
      position: 11,
      userId: meId,
      name: 'Me',
      xp: 100,
      rank: getRankForXp(100),
      attemptsCount: 1,
      bestPercent: 60,
    });
    expect(client.ttlExArgs.get(LEADERBOARD_TOP_CACHE_KEY)).toBe(LEADERBOARD_CACHE_TTL_SECONDS);
  });

  it('falls back to Postgres when Redis fails or times out', async () => {
    const topId = randomUUID();
    const now = new Date('2026-01-01T00:00:00Z');
    const db = makeSelectChain([
      [{ id: topId, name: 'Top', xp: 500, attemptsCount: 2, bestPercent: 80, createdAt: now }],
      [{ id: topId, name: 'Top', xp: 500, attemptsCount: 2, bestPercent: 80, createdAt: now }],
    ]);
    const client = new FakeRedisClient();
    client.mode = 'hang';
    const { logger, lines } = captureLogger();
    const service = createLeaderboardService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });

    const first = await service.getLeaderboard(null);
    expect(first.items).toHaveLength(1);
    expect(first.myPlace).toBeNull();

    client.mode = 'fail';
    const second = await service.getLeaderboard(null);
    expect(second.items).toHaveLength(1);
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);
  });

  it('returns myPlace null if current user is no longer active in Postgres', async () => {
    const db = makeSelectChain([[], []]);
    const { logger } = captureLogger();
    const service = createLeaderboardService({ db, redis: null, logger });

    const res = await service.getLeaderboard(makeAuthUser());
    expect(res).toEqual({ items: [], myPlace: null });
  });
});

describe('GET /api/leaderboard route (unit)', () => {
  it('ignores unknown query params and returns validated leaderboard payload', async () => {
    const client = new FakeRedisClient();
    client.values.set(LEADERBOARD_TOP_CACHE_KEY, JSON.stringify([]));
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db: makeSelectChain([]) },
    });

    const res = await request(app).get('/api/leaderboard?foo=bar&limit=999');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(leaderboardResponseSchema.parse(res.body)).toEqual({ items: [], myPlace: null });
  });
});
