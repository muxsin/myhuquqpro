import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { signAccessToken } from '../../core/auth/tokens.js';
import { ACCESS_COOKIE_NAME, DEV_JWT_ACCESS_SECRET } from '../../core/config/constants.js';
import {
  DUEL_CREATE_RATE_LIMIT,
  DUEL_NAME_MAX_LENGTH,
  DUEL_QUESTION_COUNT,
  DUEL_SLUG_ALPHABET,
  DUEL_SLUG_LENGTH,
  DUEL_SLUG_RE,
} from '../../core/config/duels.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import type { ErrorCode } from '../../core/http/app-error.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { createDuelAttemptInTx } from '../practice/attempts.service.js';
import { createDuelPolicy, toSelectedDuelItems } from './duels.kind-policy.js';
import { pickDuelQuestionsFromPool } from './duels.picker.js';
import { formatDuelDisplayName, generateDuelSlug } from './duels.service.js';

function expectThrowsAppError(fn: () => unknown, code: ErrorCode, status: number): void {
  try {
    fn();
    expect.unreachable(`Expected AppError ${code}`);
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ code, status });
  }
}

function makeAuthDb(
  usersById: Record<string, { id: string; role: 'user' | 'admin' }>,
): RootDatabase {
  return {
    select: () => ({
      from: () => ({
        where: () => {
          const user = Object.values(usersById)[0];
          const row = user
            ? {
                id: user.id,
                email: `${user.id}@example.uz`,
                name: 'Duel Player',
                role: user.role,
                isOwner: false,
                locale: 'uz',
                proUntil: null,
                coins: 0,
                xp: 0,
                attemptsCount: 0,
                bestPercent: null,
                bestGrade: null,
                blockedAt: null,
                deletedAt: null,
              }
            : undefined;
          return Promise.resolve(row ? [row] : []);
        },
      }),
    }),
  } as unknown as RootDatabase;
}

function makeFakeTx(
  rows: readonly unknown[] = [],
): Parameters<ReturnType<typeof createDuelPolicy>['gate']>[0]['tx'] {
  return {
    select: () => ({
      from: () => ({
        innerJoin: () => ({
          where: () => ({
            orderBy: () => ({
              limit: () => Promise.resolve(rows),
            }),
          }),
        }),
      }),
    }),
  } as unknown as Parameters<ReturnType<typeof createDuelPolicy>['gate']>[0]['tx'];
}

async function makeUserCookie(userId: string): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role: 'user' },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

describe('duels picker and helpers (unit)', () => {
  it('picks unseen questions first across pool and generates valid option permutations', () => {
    const pool = Array.from({ length: 40 }, (_, i) => ({
      id: `q_${i + 1}`,
      seenAt: i < 25 ? new Date('2026-12-01T00:00:00.000Z') : null,
    }));

    const picked = pickDuelQuestionsFromPool(pool, DUEL_QUESTION_COUNT);

    expect(picked.questionIds).toHaveLength(25);
    expect(new Set(picked.questionIds).size).toBe(25);
    const unseen = pool.filter((q) => q.seenAt === null).map((q) => q.id);
    for (const id of unseen) {
      expect(picked.questionIds).toContain(id);
    }
    expect(picked.optionOrders).toHaveLength(25);
    for (const order of picked.optionOrders) {
      expect([...order].sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);
    }
  });

  it('throws 404 NOT_FOUND when question pool is empty', () => {
    expectThrowsAppError(() => pickDuelQuestionsFromPool([], 25), 'NOT_FOUND', 404);
    expectThrowsAppError(
      () => pickDuelQuestionsFromPool([{ id: 'q_1', seenAt: null }], 0),
      'NOT_FOUND',
      404,
    );
  });

  it('trims and caps display names at 60 characters and generates valid 10-char slugs', () => {
    const padded = `   ${'Z'.repeat(80)}   `;
    expect(formatDuelDisplayName(padded)).toBe('Z'.repeat(DUEL_NAME_MAX_LENGTH));
    expect(formatDuelDisplayName('   ')).toBe('');

    for (let i = 0; i < 20; i += 1) {
      const slug = generateDuelSlug();
      expect(slug).toHaveLength(DUEL_SLUG_LENGTH);
      expect(DUEL_SLUG_RE.test(slug)).toBe(true);
      for (const ch of slug) {
        expect(DUEL_SLUG_ALPHABET).toContain(ch);
      }
    }
  });
});

describe('duel kind policy (unit)', () => {
  it('enforces exam mode, no timer, seated gate, and preset selection', async () => {
    const policy = createDuelPolicy();
    expect(policy.kind).toBe('duel');
    expect(policy.mode).toBe('exam');
    expect(policy.durationSeconds({ kind: 'duel' })).toBeNull();

    const now = new Date();
    await expect(
      policy.gate({ tx: makeFakeTx(), user: null, now, input: { kind: 'duel' } }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 });

    const user = {
      id: randomUUID(),
      email: 'u@example.uz',
      name: 'User',
      role: 'user' as const,
      isOwner: false,
      locale: 'uz',
      proUntil: null,
      coins: 0,
      xp: 0,
      attemptsCount: 0,
      bestPercent: null,
      bestGrade: null,
    };

    await expect(
      policy.gate({ tx: makeFakeTx([]), user, now, input: { kind: 'duel' } }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 });

    await expect(
      policy.select({ tx: makeFakeTx([]), user, now, input: { kind: 'duel' } }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 });

    await expect(
      policy.select({ tx: makeFakeTx([]), user: null, now, input: { kind: 'duel' } }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 });

    const pendingRow = {
      duel: {
        questionIds: ['q1', 'q2'],
        optionOrders: [
          [1, 0, 3, 2],
          [3, 2, 1, 0],
        ],
      },
      participant: { duelId: randomUUID(), seat: 1, userId: user.id, attemptId: null },
    };

    await expect(
      policy.gate({ tx: makeFakeTx([pendingRow]), user, now, input: { kind: 'duel' } }),
    ).resolves.toBeUndefined();

    await expect(
      policy.select({ tx: makeFakeTx([pendingRow]), user, now, input: { kind: 'duel' } }),
    ).resolves.toEqual([
      { questionId: 'q1', optionOrder: [1, 0, 3, 2] },
      { questionId: 'q2', optionOrder: [3, 2, 1, 0] },
    ]);
  });

  it('rejects invalid duel option orders in toSelectedDuelItems', () => {
    expectThrowsAppError(() => toSelectedDuelItems(['q1'], [[0, 0, 1, 2]]), 'INTERNAL', 500);
    expectThrowsAppError(() => toSelectedDuelItems(['q1', 'q2'], [[0, 1, 2, 3]]), 'INTERNAL', 500);
  });

  it('rejects empty items in createDuelAttemptInTx', async () => {
    const tx = makeFakeTx();
    await expect(
      createDuelAttemptInTx(tx, {
        userId: randomUUID(),
        items: [],
        now: new Date(),
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 422 });
  });

  it('skips duel settlement in policy.onFinish when duel mode is live', async () => {
    const policy = createDuelPolicy();
    const attemptId = randomUUID();
    const userId = randomUUID();
    const duelId = randomUUID();
    let call = 0;
    const tx = {
      select: () => ({
        from: () => ({
          where: () => {
            const idx = call++;
            if (idx === 0) {
              return Promise.resolve([{ duelId, seat: 1, userId, attemptId }]);
            }
            return {
              for: () => Promise.resolve([{ id: duelId, mode: 'live', status: 'in_progress' }]),
            };
          },
        }),
      }),
    } as unknown as Parameters<NonNullable<ReturnType<typeof createDuelPolicy>['onFinish']>>[0];

    await expect(
      policy.onFinish?.(tx, {
        attemptId,
        userId,
        kind: 'duel',
        source: null,
        topicId: null,
        questionCount: 25,
        correctCount: 20,
        newCorrectCount: 5,
        percent: 80,
        grade: 'A',
        startedAt: new Date(0),
        finishedAt: new Date(10_000),
      }),
    ).resolves.toBeUndefined();
  });
});

describe('duels routes auth, validation, live 503, and rate limit (unit)', () => {
  it('requires authentication on all duel endpoints and /api/me/duels', async () => {
    const db = makeAuthDb({});
    const { app } = buildTestApp({ db: { ping: () => Promise.resolve(true), db } });

    expect((await request(app).post('/api/duels').send({ mode: 'link' })).status).toBe(401);
    expect((await request(app).get('/api/duels/AbCd2345Xy')).status).toBe(401);
    expect((await request(app).post('/api/duels/AbCd2345Xy/join')).status).toBe(401);
    expect((await request(app).get('/api/me/duels')).status).toBe(401);
  });

  it('rejects strict validation errors (422) and POST /api/attempts { kind: duel } (422)', async () => {
    const userId = randomUUID();
    const db = makeAuthDb({ [userId]: { id: userId, role: 'user' } });
    const { app } = buildTestApp({ db: { ping: () => Promise.resolve(true), db } });
    const cookie = await makeUserCookie(userId);

    const badCreatePayloads = [
      {},
      { mode: 'invalid' },
      { mode: 'link', extra: true },
      { mode: 'link', score: 25 },
    ];
    for (const payload of badCreatePayloads) {
      const res = await request(app).post('/api/duels').set('Cookie', cookie).send(payload);
      expect(res.status).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }

    const badSlugs = ['abc', 'bad!slug', 'slug%20space', 'x'.repeat(40)];
    for (const slug of badSlugs) {
      const getRes = await request(app).get(`/api/duels/${slug}`).set('Cookie', cookie);
      expect(getRes.status).toBe(422);
      const joinRes = await request(app).post(`/api/duels/${slug}/join`).set('Cookie', cookie);
      expect(joinRes.status).toBe(422);
    }

    const badJoinBody = await request(app)
      .post('/api/duels/AbCd2345Xy/join')
      .set('Cookie', cookie)
      .send({ score: 25 });
    expect(badJoinBody.status).toBe(422);

    const badListQueries = ['?page=0', '?page=abc', '?size=0', '?size=51', '?page=1&extra=1'];
    for (const query of badListQueries) {
      const listRes = await request(app).get(`/api/me/duels${query}`).set('Cookie', cookie);
      expect(listRes.status).toBe(422);
    }

    const duelAttemptRes = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'duel' });
    expect(duelAttemptRes.status).toBe(422);
    expect(errorBody(duelAttemptRes).error.code).toBe('VALIDATION_ERROR');

    const guestDuelAttemptRes = await request(app).post('/api/attempts').send({ kind: 'duel' });
    expect(guestDuelAttemptRes.status).toBe(422);
  });

  it('returns 503 LIVE_UNAVAILABLE for mode: live and enforces 10/hr/user create rate limit', async () => {
    const userId = randomUUID();
    const db = makeAuthDb({ [userId]: { id: userId, role: 'user' } });
    const cookie = await makeUserCookie(userId);

    const redisClient = new FakeRedisClient();
    const { app } = buildTestApp({
      db: { ping: () => Promise.resolve(true), db },
      redis: fakeRedisHandle(redisClient, true),
    });

    for (let i = 0; i < DUEL_CREATE_RATE_LIMIT; i += 1) {
      const res = await request(app)
        .post('/api/duels')
        .set('Cookie', cookie)
        .send({ mode: 'live' });
      expect(res.status).toBe(503);
      expect(errorBody(res).error.code).toBe('LIVE_UNAVAILABLE');
    }

    const limitedRes = await request(app)
      .post('/api/duels')
      .set('Cookie', cookie)
      .send({ mode: 'live' });
    expect(limitedRes.status).toBe(429);
    expect(errorBody(limitedRes).error.code).toBe('RATE_LIMITED');
  });
});
