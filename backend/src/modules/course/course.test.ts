import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import type { AuthUser } from '../../core/auth/active-user.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import { CACHE_TTL, courseLecturesCacheKey } from '../../core/cache/keys.js';
import {
  ACCESS_COOKIE_NAME,
  COURSE_S2_QUESTION_COUNT,
  COURSE_S3_MINUTES,
  COURSE_S3_QUESTION_COUNT,
  DEV_JWT_ACCESS_SECRET,
} from '../../core/config/constants.js';
import { users } from '../../core/db/schema/accounts.js';
import { courseProgress, userQuestionState } from '../../core/db/schema/activity.js';
import { questions, topics } from '../../core/db/schema/content.js';
import type { RootDatabase, Tx } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import { createCourseS2Policy, createCourseS3Policy } from './course.policies.js';
import { courseWorkspaceResponseSchema } from './course.schema.js';
import { createCourseService } from './course.service.js';

function makeAuthUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: randomUUID(),
    email: 'student@example.uz',
    name: 'Test Student',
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

async function makeAccessCookie(userId: string): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role: 'user' },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

function makeCourseServiceDbStub(options: {
  authUser?: AuthUser | null;
  topicRow?: {
    id: string;
    sort: number;
    icon: string;
    name: { uz: string };
    description: { uz: string };
  } | null;
  lectureRows?: unknown[];
  progressRow?: unknown;
  certRow?: unknown;
}) {
  const select = vi.fn().mockImplementation(() => ({
    from: vi.fn().mockImplementation((table: unknown) => {
      if (table === users) {
        return {
          where: vi.fn().mockResolvedValue(options.authUser ? [options.authUser] : []),
        };
      }
      if (table === topics) {
        return {
          where: vi.fn().mockResolvedValue(options.topicRow ? [options.topicRow] : []),
          orderBy: vi.fn().mockResolvedValue(options.topicRow ? [options.topicRow] : []),
        };
      }
      if (table === courseProgress) {
        return {
          where: vi.fn().mockResolvedValue(options.progressRow ? [options.progressRow] : []),
        };
      }
      return {
        where: vi.fn().mockImplementation(() => {
          const rows = options.lectureRows ?? [];
          return {
            orderBy: vi.fn().mockResolvedValue(rows),
            then: (resolve: (value: unknown) => unknown) =>
              Promise.resolve(options.certRow ? [options.certRow] : []).then(resolve),
          };
        }),
      };
    }),
  }));

  return {
    db: { select } as unknown as RootDatabase,
    select,
  };
}

function makePolicyDbStub(options: {
  topicExists?: boolean;
  progressRow?: {
    userId: string;
    topicId: string;
    readAt: Date | null;
    s2Best: number | null;
    s2PassedAt: Date | null;
    s3Best: number | null;
    s3PassedAt: Date | null;
  } | null;
  pool?: { id: string; type: 'mcq' | 'open' }[];
  seenIds?: string[];
}) {
  const select = vi.fn().mockImplementation(() => ({
    from: vi.fn().mockImplementation((table: unknown) => {
      if (table === topics) {
        return {
          where: vi
            .fn()
            .mockResolvedValue(options.topicExists === false ? [] : [{ id: 'konstitutsiya' }]),
        };
      }
      if (table === courseProgress) {
        return {
          where: vi.fn().mockResolvedValue(options.progressRow ? [options.progressRow] : []),
        };
      }
      if (table === questions) {
        return {
          where: vi.fn().mockReturnValue({
            orderBy: vi.fn().mockResolvedValue(options.pool ?? []),
          }),
        };
      }
      if (table === userQuestionState) {
        return {
          where: vi
            .fn()
            .mockResolvedValue((options.seenIds ?? []).map((questionId) => ({ questionId }))),
        };
      }
      throw new Error('Unexpected table queried');
    }),
  }));

  return { db: { select } as unknown as Tx, select };
}

describe('course service & caching (unit)', () => {
  it('returns cached public { topic, lectures } on Redis hit without querying topics/lectures and keeps progress per-user', async () => {
    const topic = {
      id: 'konstitutsiya',
      sort: 1,
      icon: 'scale',
      name: { uz: 'Konstitutsiya' },
      description: { uz: 'Asosiy qonun' },
    };
    const lectures = [
      {
        id: randomUUID(),
        position: 1,
        heading: { uz: '1-bob' },
        body: { uz: 'Matn 1' },
      },
    ];
    const client = new FakeRedisClient();
    const key = courseLecturesCacheKey('konstitutsiya');
    client.values.set(key, JSON.stringify({ topic, lectures }));

    const userId = randomUUID();
    const { db, select } = makeCourseServiceDbStub({
      progressRow: {
        userId,
        topicId: 'konstitutsiya',
        readAt: new Date('2026-06-01T10:00:00.000Z'),
        s2Best: 80,
        s2PassedAt: new Date('2026-06-01T10:10:00.000Z'),
        s3Best: null,
        s3PassedAt: null,
      },
    });
    const { logger } = captureLogger();
    const service = createCourseService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const guestWorkspace = await service.getWorkspace('konstitutsiya', null);
    expect(guestWorkspace.topic).toEqual(topic);
    expect(guestWorkspace.lectures).toEqual(lectures);
    expect(guestWorkspace.progress.readAt).toBeNull();
    expect(guestWorkspace.stages.s2Unlocked).toBe(false);
    expect(select).not.toHaveBeenCalled();

    const userWorkspace = await service.getWorkspace('konstitutsiya', userId);
    expect(userWorkspace.topic).toEqual(topic);
    expect(userWorkspace.lectures).toEqual(lectures);
    expect(userWorkspace.progress.s2Best).toBe(80);
    expect(userWorkspace.stages).toEqual({
      s1Read: true,
      s2Unlocked: true,
      s2Passed: true,
      s3Unlocked: true,
      s3Passed: false,
    });
    expect(courseWorkspaceResponseSchema.parse(userWorkspace)).toEqual(userWorkspace);
  });

  it('populates Redis on cache miss with ONLY { topic, lectures } and TTL 3600s, and supports invalidation', async () => {
    const topic = {
      id: 'mehnat',
      sort: 2,
      icon: 'briefcase',
      name: { uz: 'Mehnat' },
      description: { uz: 'Mehnat huquqi' },
    };
    const lectures = [
      { id: randomUUID(), position: 1, heading: { uz: 'Kirish' }, body: { uz: 'Batafsil' } },
    ];
    const { db } = makeCourseServiceDbStub({ topicRow: topic, lectureRows: lectures });
    const client = new FakeRedisClient();
    const { logger } = captureLogger();
    const service = createCourseService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const res = await service.getWorkspace('mehnat', null);
    expect(res.lectures).toEqual(lectures);

    const key = courseLecturesCacheKey('mehnat');
    expect(client.ttlExArgs.get(key)).toBe(CACHE_TTL.courseLectures);
    const cachedObj = JSON.parse(client.values.get(key) ?? '{}') as Record<string, unknown>;
    expect(Object.keys(cachedObj).sort()).toEqual(['lectures', 'topic']);
    expect(cachedObj).not.toHaveProperty('progress');
    expect(cachedObj).not.toHaveProperty('stages');
    expect(cachedObj).not.toHaveProperty('certificateCode');

    await service.invalidateLecturesCache('mehnat');
    expect(client.values.has(key)).toBe(false);
  });

  it('falls back to Postgres when Redis hangs, fails, or holds corrupt JSON, and throws 404 when topic missing', async () => {
    const topic = {
      id: 'fuqarolik',
      sort: 3,
      icon: 'book',
      name: { uz: 'Fuqarolik' },
      description: { uz: 'Tavsif' },
    };
    const { db } = makeCourseServiceDbStub({ topicRow: topic, lectureRows: [] });
    const client = new FakeRedisClient();
    client.mode = 'hang';
    const { logger, lines } = captureLogger();
    const service = createCourseService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });

    expect((await service.getWorkspace('fuqarolik', null)).topic).toEqual(topic);

    client.mode = 'fail';
    expect((await service.getWorkspace('fuqarolik', null)).topic).toEqual(topic);

    client.mode = 'ok';
    client.values.set(courseLecturesCacheKey('fuqarolik'), JSON.stringify({ broken: true }));
    expect((await service.getWorkspace('fuqarolik', null)).topic).toEqual(topic);
    expect(lines.some((line) => line.level === LEVEL.warn)).toBe(true);

    const missingDb = makeCourseServiceDbStub({ topicRow: null });
    const missingService = createCourseService({ db: missingDb.db, redis: null, logger });
    await expect(missingService.getWorkspace('unknown', null)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
    });
  });
});

describe('course routes validation & auth (unit)', () => {
  it('enforces 401 on POST /course/:topicId/read for guests and 422 for invalid topicId params', async () => {
    const authUser = makeAuthUser();
    const { db } = makeCourseServiceDbStub({ authUser, topicRow: null });
    const { app } = buildTestApp({ db: { ...fakeDb(), db } });

    const guestRead = await request(app).post('/api/course/konstitutsiya/read');
    expect(guestRead.status).toBe(401);
    expect(errorBody(guestRead).error.code).toBe('UNAUTHORIZED');

    const cookie = await makeAccessCookie(authUser.id);
    const longTopic = 'x'.repeat(65);

    for (const badPath of [
      `/api/course/${encodeURIComponent('   ')}`,
      `/api/course/${longTopic}`,
    ]) {
      const res = await request(app).get(badPath);
      expect(res.status).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }

    for (const badReadPath of [
      `/api/course/${encodeURIComponent('   ')}/read`,
      `/api/course/${longTopic}/read`,
    ]) {
      const res = await request(app).post(badReadPath).set('Cookie', cookie);
      expect(res.status).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }
  });
});

describe('course stage policies (unit)', () => {
  it('enforces s2 and s3 gates (401 guest, 422 missing topicId, 404 unknown topic, 403 STAGE_LOCKED, 409 PROFILE_NAME_REQUIRED) and durations', async () => {
    const s2 = createCourseS2Policy();
    const s3 = createCourseS3Policy();
    const now = new Date('2026-06-01T10:00:00.000Z');
    const user = makeAuthUser();

    expect(s2.kind).toBe('course_s2');
    expect(s2.mode).toBe('practice');
    expect(s2.durationSeconds({ kind: 'course_s2', timerMinutes: 30 })).toBeNull();

    expect(s3.kind).toBe('course_s3');
    expect(s3.mode).toBe('exam');
    expect(s3.durationSeconds({ kind: 'course_s3', timerMinutes: 90 })).toBe(
      COURSE_S3_MINUTES * 60,
    );

    const { db: emptyTx } = makePolicyDbStub({});

    await expect(
      Promise.resolve().then(() =>
        s2.gate({
          tx: emptyTx,
          user: null,
          now,
          input: { kind: 'course_s2', topicId: 'konstitutsiya' },
        }),
      ),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 });

    await expect(
      Promise.resolve().then(() =>
        s3.gate({
          tx: emptyTx,
          user: null,
          now,
          input: { kind: 'course_s3', topicId: 'konstitutsiya' },
        }),
      ),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 });

    await expect(
      Promise.resolve().then(() =>
        s2.gate({ tx: emptyTx, user, now, input: { kind: 'course_s2' } }),
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 422 });

    const { db: missingTopicTx } = makePolicyDbStub({ topicExists: false });
    await expect(
      Promise.resolve().then(() =>
        s2.gate({ tx: missingTopicTx, user, now, input: { kind: 'course_s2', topicId: 'nope' } }),
      ),
    ).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });

    const { db: unreadTx } = makePolicyDbStub({ progressRow: null });
    await expect(
      Promise.resolve().then(() =>
        s2.gate({
          tx: unreadTx,
          user,
          now,
          input: { kind: 'course_s2', topicId: 'konstitutsiya' },
        }),
      ),
    ).rejects.toMatchObject({ code: 'STAGE_LOCKED', status: 403 });

    const { db: lowS2Tx } = makePolicyDbStub({
      progressRow: {
        userId: user.id,
        topicId: 'konstitutsiya',
        readAt: now,
        s2Best: 79,
        s2PassedAt: null,
        s3Best: null,
        s3PassedAt: null,
      },
    });
    await expect(
      Promise.resolve().then(() =>
        s3.gate({ tx: lowS2Tx, user, now, input: { kind: 'course_s3', topicId: 'konstitutsiya' } }),
      ),
    ).rejects.toMatchObject({ code: 'STAGE_LOCKED', status: 403 });

    const { db: readyS3Tx } = makePolicyDbStub({
      progressRow: {
        userId: user.id,
        topicId: 'konstitutsiya',
        readAt: now,
        s2Best: 80,
        s2PassedAt: now,
        s3Best: null,
        s3PassedAt: null,
      },
    });
    await expect(
      Promise.resolve().then(() =>
        s3.gate({
          tx: readyS3Tx,
          user: makeAuthUser({ name: '   ' }),
          now,
          input: { kind: 'course_s3', topicId: 'konstitutsiya' },
        }),
      ),
    ).rejects.toMatchObject({ code: 'PROFILE_NAME_REQUIRED', status: 409 });

    await expect(
      Promise.resolve().then(() =>
        s3.gate({
          tx: readyS3Tx,
          user,
          now,
          input: { kind: 'course_s3', topicId: 'konstitutsiya' },
        }),
      ),
    ).resolves.toBeUndefined();
  });

  it('selects 15/20 items unseen-first, shuffles MCQ optionOrder, sets open optionOrder null, and throws 404 on empty pool', async () => {
    const s2 = createCourseS2Policy();
    const s3 = createCourseS3Policy();
    const user = makeAuthUser();
    const now = new Date();

    const pool = Array.from({ length: 25 }, (_, i) => ({
      id: `q_${String(i + 1).padStart(2, '0')}`,
      type: i < 20 ? ('mcq' as const) : ('open' as const),
    }));
    const seenIds = pool.slice(0, 15).map((q) => q.id);
    const unseenIds = pool.slice(15).map((q) => q.id);

    const { db: poolTx } = makePolicyDbStub({ pool, seenIds });
    const s2Items = await s2.select({
      tx: poolTx,
      user,
      now,
      input: { kind: 'course_s2', topicId: 'konstitutsiya' },
    });
    expect(s2Items).toHaveLength(COURSE_S2_QUESTION_COUNT);
    for (const id of unseenIds) {
      expect(s2Items.map((item) => item.questionId)).toContain(id);
    }
    for (const item of s2Items) {
      const q = pool.find((entry) => entry.id === item.questionId)!;
      if (q.type === 'mcq') {
        expect(item.optionOrder).toHaveLength(4);
        expect([...item.optionOrder!].sort()).toEqual([0, 1, 2, 3]);
      } else {
        expect(item.optionOrder).toBeNull();
      }
    }

    const s3Items = await s3.select({
      tx: poolTx,
      user,
      now,
      input: { kind: 'course_s3', topicId: 'konstitutsiya' },
    });
    expect(s3Items).toHaveLength(COURSE_S3_QUESTION_COUNT);
    for (const id of unseenIds) {
      expect(s3Items.map((item) => item.questionId)).toContain(id);
    }

    const { db: emptyPoolTx } = makePolicyDbStub({ pool: [] });
    await expect(
      s2.select({
        tx: emptyPoolTx,
        user,
        now,
        input: { kind: 'course_s2', topicId: 'konstitutsiya' },
      }),
    ).rejects.toBeInstanceOf(AppError);
  });
});
