import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../../core/auth/active-user.js';
import { CACHE_TTL } from '../../core/cache/keys.js';
import { EXAM_MINUTES } from '../../core/config/constants.js';
import { userQuestionState } from '../../core/db/schema/activity.js';
import { questions, scenarioSets } from '../../core/db/schema/content.js';
import type { RootDatabase, Tx } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { createExamPolicy } from './exam.policy.js';
import { examPoolCacheKeys, findSeenQuestionIdsInPools } from './exam.repository.js';
import { createExamService } from './exam.service.js';

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: randomUUID(),
    email: 'user@example.uz',
    name: 'Test User',
    role: 'user',
    isOwner: false,
    locale: 'uz',
    proUntil: null,
    coins: 0,
    xp: 0,
    attemptsCount: 0,
    bestPercent: null,
    bestGrade: null,
    ...overrides,
  };
}

function makePoolDbStub(options: {
  y1Ids?: readonly string[];
  y2Rows?: readonly { scenarioSetId: string; questionId: string }[];
  openIds?: readonly string[];
  seenIds?: readonly string[];
}) {
  const y1Rows = (options.y1Ids ?? []).map((id) => ({ id }));
  const y2Rows = [...(options.y2Rows ?? [])];
  const openRows = (options.openIds ?? []).map((id) => ({ id }));
  const seenRows = (options.seenIds ?? []).map((questionId) => ({ questionId }));
  let questionsCallCount = 0;

  const select = vi.fn().mockImplementation(() => ({
    from: vi.fn().mockImplementation((table: unknown) => {
      if (table === scenarioSets) {
        const orderBy = vi.fn().mockResolvedValue(y2Rows);
        const where = vi.fn().mockReturnValue({ orderBy });
        const innerJoin = vi.fn().mockReturnValue({ where });
        return { innerJoin };
      }
      if (table === userQuestionState) {
        const where = vi.fn().mockResolvedValue(seenRows);
        return { where };
      }
      if (table === questions) {
        questionsCallCount += 1;
        const rows = questionsCallCount % 2 === 1 ? y1Rows : openRows;
        const orderBy = vi.fn().mockResolvedValue(rows);
        const where = vi.fn().mockReturnValue({ orderBy });
        return { where };
      }
      throw new Error('Unexpected table queried');
    }),
  }));

  return {
    db: { select } as unknown as RootDatabase,
    select,
  };
}

function makeSamplePools() {
  const y1Ids = Array.from({ length: 40 }, (_, i) => `y1_${String(i + 1).padStart(2, '0')}`);
  const y2Sets = [1, 2, 3, 4].map((setNum) => ({
    scenarioSetId: `c_y2_${setNum}`,
    questionIds: [1, 2, 3].map((itemNum) => `c_y2_${setNum}_${itemNum}`),
  }));
  const y2Rows = y2Sets.flatMap((set) =>
    set.questionIds.map((questionId) => ({ scenarioSetId: set.scenarioSetId, questionId })),
  );
  const openIds = Array.from({ length: 15 }, (_, i) => `c_o_${String(i + 1).padStart(2, '0')}`);
  return { y1Ids, y2Sets, y2Rows, openIds };
}

describe('exam module (unit)', () => {
  it('exports the three canonical pool cache keys', () => {
    expect(examPoolCacheKeys()).toEqual([
      'mhp:exams:pool:y1',
      'mhp:exams:pool:y2',
      'mhp:exams:pool:open',
    ]);
  });

  it('enforces PRO gate (401 guest, 403 non-PRO & expired PRO, allow active PRO & admin) and fixed 90m duration', () => {
    const { logger } = captureLogger();
    const { db } = makePoolDbStub({});
    const policy = createExamPolicy({ db, redis: null, logger });
    const tx = db as unknown as Tx;
    const now = new Date('2026-06-01T10:00:00.000Z');

    expect(policy.kind).toBe('exam');
    expect(policy.mode).toBe('exam');
    expect(policy.durationSeconds({ kind: 'exam', timerMinutes: 15 })).toBe(EXAM_MINUTES * 60);

    try {
      void policy.gate({ tx, user: null, now, input: { kind: 'exam' } });
      expect.unreachable('expected UNAUTHORIZED');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe('UNAUTHORIZED');
      expect((error as AppError).status).toBe(401);
    }

    for (const badPro of [
      makeUser({ role: 'user', proUntil: null }),
      makeUser({ role: 'user', proUntil: now }),
      makeUser({ role: 'user', proUntil: new Date(now.getTime() - 1) }),
    ]) {
      try {
        void policy.gate({ tx, user: badPro, now, input: { kind: 'exam' } });
        expect.unreachable('expected PRO_REQUIRED');
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe('PRO_REQUIRED');
        expect((error as AppError).status).toBe(403);
      }
    }

    expect(() => {
      void policy.gate({
        tx,
        user: makeUser({ role: 'user', proUntil: new Date(now.getTime() + 1) }),
        now,
        input: { kind: 'exam' },
      });
    }).not.toThrow();

    expect(() => {
      void policy.gate({
        tx,
        user: makeUser({ role: 'admin', proUntil: null }),
        now,
        input: { kind: 'exam' },
      });
    }).not.toThrow();
  });

  it('uses Redis cache hit for pools without querying questions/scenario_sets and picks 45 unseen-first items', async () => {
    const { y1Ids, y2Sets, openIds } = makeSamplePools();
    const seenIds = [
      ...y1Ids.slice(0, 35),
      'c_y2_1_2',
      'c_y2_2_1',
      'c_y2_3_3',
      ...openIds.slice(0, 12),
    ];
    const { db, select } = makePoolDbStub({ seenIds });
    const redisClient = new FakeRedisClient();
    redisClient.values.set('mhp:exams:pool:y1', JSON.stringify(y1Ids));
    redisClient.values.set('mhp:exams:pool:y2', JSON.stringify(y2Sets));
    redisClient.values.set('mhp:exams:pool:open', JSON.stringify(openIds));

    const { logger } = captureLogger();
    const policy = createExamPolicy({
      db,
      redis: fakeRedisHandle(redisClient, true),
      logger,
    });

    const user = makeUser({ proUntil: new Date('2026-12-01T00:00:00Z') });
    const selected = await policy.select({
      tx: db as unknown as Tx,
      user,
      now: new Date(),
      input: { kind: 'exam' },
    });

    expect(selected).toHaveLength(45);
    expect(select).toHaveBeenCalledTimes(1);

    const y1Picked = selected.slice(0, 32);
    const y2Picked = selected.slice(32, 35);
    const openPicked = selected.slice(35, 45);

    expect(y1Picked.every((item) => item.section === 'y1' && item.optionOrder?.length === 4)).toBe(
      true,
    );
    for (const unseenY1 of y1Ids.slice(35)) {
      expect(y1Picked.map((i) => i.questionId)).toContain(unseenY1);
    }

    expect(y2Picked.map((i) => i.questionId)).toEqual(['c_y2_4_1', 'c_y2_4_2', 'c_y2_4_3']);
    expect(y2Picked.every((item) => item.section === 'y2' && item.optionOrder?.length === 4)).toBe(
      true,
    );

    expect(openPicked.every((item) => item.section === 'open' && item.optionOrder === null)).toBe(
      true,
    );
    for (const unseenOpen of openIds.slice(12)) {
      expect(openPicked.map((i) => i.questionId)).toContain(unseenOpen);
    }

    expect(new Set(selected.map((item) => item.questionId)).size).toBe(45);
  });

  it('populates Redis cache on miss with 3600s TTL and invalidates all pool keys', async () => {
    const { y1Ids, y2Rows, openIds } = makeSamplePools();
    const { db } = makePoolDbStub({ y1Ids, y2Rows, openIds, seenIds: [] });
    const redisClient = new FakeRedisClient();
    const { logger } = captureLogger();
    const service = createExamService({
      db,
      redis: fakeRedisHandle(redisClient, true),
      logger,
    });

    const items = await service.selectExamItems({ userId: randomUUID() });
    expect(items).toHaveLength(45);

    for (const key of examPoolCacheKeys()) {
      expect(redisClient.values.has(key)).toBe(true);
      expect(redisClient.ttlExArgs.get(key)).toBe(CACHE_TTL.examPool);
    }

    await service.invalidatePools();
    for (const key of examPoolCacheKeys()) {
      expect(redisClient.values.has(key)).toBe(false);
    }
  });

  it('falls back to Postgres when Redis hangs, fails, or holds corrupt JSON, and deduplicates overlapping pools', async () => {
    const { y1Ids, y2Rows, openIds } = makeSamplePools();
    const { db } = makePoolDbStub({ y1Ids, y2Rows, openIds, seenIds: [] });
    const redisClient = new FakeRedisClient();
    redisClient.mode = 'hang';
    const { logger, lines } = captureLogger();
    const service = createExamService({
      db,
      redis: fakeRedisHandle(redisClient, true),
      logger,
      cacheTimeoutMs: 15,
    });

    const fromHang = await service.selectExamItems({ userId: null });
    expect(fromHang).toHaveLength(45);

    redisClient.mode = 'fail';
    const fromFail = await service.selectExamItems({ userId: null });
    expect(fromFail).toHaveLength(45);

    redisClient.mode = 'ok';
    redisClient.values.set('mhp:exams:pool:y1', JSON.stringify(y1Ids));
    redisClient.values.set('mhp:exams:pool:y2', JSON.stringify([{ bad: true }]));
    redisClient.values.set('mhp:exams:pool:open', JSON.stringify([...y1Ids, ...openIds]));

    const fromOverlapAndCorrupt = await service.selectExamItems({ userId: null });
    expect(fromOverlapAndCorrupt).toHaveLength(45);
    expect(new Set(fromOverlapAndCorrupt.map((item) => item.questionId)).size).toBe(45);
    expect(lines.some((line) => line.level === LEVEL.warn)).toBe(true);
  });

  it('throws 404 NOT_FOUND when no active exam questions exist and handles empty pool seen-query', async () => {
    const { db, select } = makePoolDbStub({ y1Ids: [], y2Rows: [], openIds: [] });
    const { logger } = captureLogger();
    const policy = createExamPolicy({ db, redis: null, logger });
    const service = createExamService({ db, redis: null, logger });

    await expect(findSeenQuestionIdsInPools(db, randomUUID(), [])).resolves.toEqual([]);
    expect(select).not.toHaveBeenCalled();

    await expect(
      policy.select({
        tx: db as unknown as Tx,
        user: null,
        now: new Date(),
        input: { kind: 'exam' },
      }),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
    });

    await expect(service.selectExamItems({ userId: randomUUID() })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
    });
  });
});
