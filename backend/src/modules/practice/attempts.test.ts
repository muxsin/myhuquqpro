import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { AttemptPolicy, AttemptRewardsHook } from '../../core/attempts/policy.js';
import {
  ACCESS_COOKIE_NAME,
  ATTEMPT_ANSWER_RATE_LIMIT,
  ATTEMPT_CREATE_RATE_LIMIT,
  GUEST_COOKIE_NAME,
} from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { createErrorHandler } from '../../core/http/error-handler.js';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { createAttemptsRouter } from './attempts.routes.js';
import { createAttemptsService } from './attempts.service.js';
import { createNotebookPolicy } from './policies/notebook.js';
import { createPracticePolicy } from './policies/practice.js';

function makeFakeRootDb(): RootDatabase {
  return {
    ...fakeDb(),
    transaction: vi.fn(),
    select: vi.fn(),
  } as unknown as RootDatabase;
}

const dummyRewardsHook: AttemptRewardsHook = {
  awardAttemptRewards: vi.fn().mockResolvedValue({ coinsAwarded: 0, xpAwarded: 0 }),
};

describe('attempts route validation (422) and rate limits (429)', () => {
  it('returns 422 VALIDATION_ERROR for malformed create, params, answer, and flag payloads', async () => {
    const { app } = buildTestApp({
      db: { ...fakeDb(), db: makeFakeRootDb() },
    });
    const validId = randomUUID();

    for (const body of [
      {},
      { kind: 'invalid_kind' },
      { kind: 'demo', timerMinutes: 10 },
      { kind: 'demo', timerMinutes: -1 },
      { kind: 'practice', topicId: '   ' },
      { kind: 'notebook', source: 'other' },
      { kind: 'demo', retryOf: 'not-a-uuid' },
    ]) {
      const res = await request(app).post('/api/attempts').send(body);
      expect(res.status).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }

    for (const methodPath of [
      () => request(app).get('/api/attempts/not-a-uuid'),
      () =>
        request(app).post('/api/attempts/not-a-uuid/answers').send({ position: 0, answer: null }),
      () => request(app).post('/api/attempts/not-a-uuid/flag').send({ position: 0 }),
      () => request(app).post('/api/attempts/not-a-uuid/finish'),
    ]) {
      const res = await methodPath();
      expect(res.status).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }

    for (const badAnswer of [
      { position: -1, answer: { selectedIndex: 0 } },
      { position: 0, answer: { selectedIndex: 4 } },
      { position: 0, answer: { selectedIndex: -1 } },
      { position: 0, answer: { text: '   ' } },
      { position: 0, answer: { text: 'x'.repeat(1001) } },
    ]) {
      const res = await request(app).post(`/api/attempts/${validId}/answers`).send(badAnswer);
      expect(res.status).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }

    const badFlag = await request(app).post(`/api/attempts/${validId}/flag`).send({ position: -1 });
    expect(badFlag.status).toBe(422);
    expect(errorBody(badFlag).error.code).toBe('VALIDATION_ERROR');
  });

  it('enforces create (20/min) and answer (60/min) rate limits strictly by IP for guests even when rotating mhp_guest cookie', async () => {
    const { app } = buildTestApp({
      db: { ...fakeDb(), db: makeFakeRootDb() },
      env: { TRUST_PROXY: 1 },
    });

    for (let i = 0; i < ATTEMPT_CREATE_RATE_LIMIT; i += 1) {
      const res = await request(app)
        .post('/api/attempts')
        .set('X-Forwarded-For', '203.0.113.10')
        .set('Cookie', `${GUEST_COOKIE_NAME}=guest-rate-${i}`)
        .send({ kind: 'demo', timerMinutes: -1 });
      expect(res.status).toBe(422);
    }

    const blockedSameIpRotatedCookie = await request(app)
      .post('/api/attempts')
      .set('X-Forwarded-For', '203.0.113.10')
      .set('Cookie', `${GUEST_COOKIE_NAME}=guest-rate-rotated-new`)
      .send({ kind: 'demo', timerMinutes: -1 });
    expect(blockedSameIpRotatedCookie.status).toBe(429);
    expect(errorBody(blockedSameIpRotatedCookie).error.code).toBe('RATE_LIMITED');

    const otherIpCreate = await request(app)
      .post('/api/attempts')
      .set('X-Forwarded-For', '203.0.113.11')
      .set('Cookie', `${GUEST_COOKIE_NAME}=guest-rate-0`)
      .send({ kind: 'demo', timerMinutes: -1 });
    expect(otherIpCreate.status).toBe(422);

    const attemptId = randomUUID();
    for (let i = 0; i < ATTEMPT_ANSWER_RATE_LIMIT; i += 1) {
      const res = await request(app)
        .post(`/api/attempts/${attemptId}/answers`)
        .set('X-Forwarded-For', '203.0.113.20')
        .set('Cookie', `${GUEST_COOKIE_NAME}=guest-ans-${i}`)
        .send({ position: -1, answer: null });
      expect(res.status).toBe(422);
    }

    const blockedAnswerRotated = await request(app)
      .post(`/api/attempts/${attemptId}/answers`)
      .set('X-Forwarded-For', '203.0.113.20')
      .set('Cookie', `${GUEST_COOKIE_NAME}=guest-ans-rotated`)
      .send({ position: 0, answer: null });
    expect(blockedAnswerRotated.status).toBe(429);
    expect(errorBody(blockedAnswerRotated).error.code).toBe('RATE_LIMITED');
  });
});

describe('attempts service and policy gates (unit)', () => {
  it('rejects unsupported attempt kinds with 422 VALIDATION_ERROR', async () => {
    const service = createAttemptsService({
      db: makeFakeRootDb(),
      policies: [],
      rewardsHook: dummyRewardsHook,
    });

    await expect(
      service.createAttempt({ user: null, guestToken: null }, { kind: 'exam' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 422 });
  });

  it('returns null on getActiveAttempt for guest without cookie without querying DB', async () => {
    const db = makeFakeRootDb();
    const service = createAttemptsService({
      db,
      policies: [],
      rewardsHook: dummyRewardsHook,
    });

    await expect(service.getActiveAttempt({ user: null, guestToken: null })).resolves.toBeNull();
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).not.toHaveBeenCalled();
  });

  it('enforces notebook gate (401 for guest, 422 for missing source) and practice gate (422 for missing topicId)', async () => {
    const notebook = createNotebookPolicy();
    const practice = createPracticePolicy();
    const tx = makeFakeRootDb() as unknown as Parameters<AttemptPolicy['gate']>[0]['tx'];
    const now = new Date();

    await expect(
      Promise.resolve().then(() =>
        notebook.gate({ tx, user: null, now, input: { kind: 'notebook', source: 'wrong' } }),
      ),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 });

    await expect(
      Promise.resolve().then(() =>
        notebook.gate({
          tx,
          user: {
            id: randomUUID(),
            email: 'u@example.uz',
            name: 'User',
            role: 'user',
            isOwner: false,
            locale: 'uz',
            proUntil: null,
            coins: 0,
            xp: 0,
            attemptsCount: 0,
            bestPercent: null,
            bestGrade: null,
          },
          now,
          input: { kind: 'notebook' },
        }),
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 422 });

    await expect(
      Promise.resolve().then(() =>
        practice.gate({ tx, user: null, now, input: { kind: 'practice' } }),
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 422 });
  });

  it('rate-limits authenticated users by user id regardless of guest cookie', async () => {
    const { logger } = captureLogger();
    const userId = randomUUID();
    const app = express();
    app.use(cookieParser());
    app.use(
      '/api/attempts',
      createAttemptsRouter({
        db: makeFakeRootDb(),
        env: { COOKIE_SECURE: false },
        redis: null,
        logger,
        guards: {
          requireAuth: (_req, _res, next) => {
            next();
          },
          requireAdmin: (_req, _res, next) => {
            next();
          },
          optionalAuth: (req, _res, next) => {
            if ((req.headers.cookie ?? '').includes(ACCESS_COOKIE_NAME)) {
              req.user = {
                id: userId,
                email: 'u@example.uz',
                name: 'User',
                role: 'user',
                isOwner: false,
                locale: 'uz',
                proUntil: null,
                coins: 0,
                xp: 0,
                attemptsCount: 0,
                bestPercent: null,
                bestGrade: null,
              };
            }
            next();
          },
        },
        policies: [],
        rewardsHook: dummyRewardsHook,
      }),
    );
    app.use(createErrorHandler(logger));

    for (let i = 0; i < ATTEMPT_CREATE_RATE_LIMIT; i += 1) {
      const res = await request(app)
        .post('/api/attempts')
        .set('Cookie', `${ACCESS_COOKIE_NAME}=tok; ${GUEST_COOKIE_NAME}=rot-${i}`)
        .send({ kind: 'exam' });
      expect(res.status).toBe(422);
    }

    const blocked = await request(app)
      .post('/api/attempts')
      .set('Cookie', `${ACCESS_COOKIE_NAME}=tok; ${GUEST_COOKIE_NAME}=fresh-guest`)
      .send({ kind: 'exam' });
    expect(blocked.status).toBe(429);
    expect(errorBody(blocked).error.code).toBe('RATE_LIMITED');
  });
});
