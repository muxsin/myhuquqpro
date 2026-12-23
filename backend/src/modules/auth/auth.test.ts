import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { createGoogleVerifier } from '../../core/auth/google.js';
import type { GoogleIdTokenClient } from '../../core/auth/google.js';
import type { RootDatabase } from '../../core/db/tx.js';
import type { Mailer } from '../../core/mail/mailer.js';
import { sessionUserSchema, toSessionUser } from '../../core/auth/session-user.js';
import { createAuthService } from './auth.service.js';

function fakeRootDb(): RootDatabase {
  return {
    ...fakeDb(),
    transaction: vi.fn(),
    select: vi.fn(),
  } as unknown as RootDatabase;
}

function makeTestApp() {
  return buildTestApp({
    db: { ...fakeDb(), db: fakeRootDb() },
  });
}

describe('toSessionUser', () => {
  it('maps AuthUser fields to SessionUser with ISO proUntil and valid locale fallback', () => {
    const proUntil = new Date('2026-06-01T12:00:00Z');
    const dto = toSessionUser(
      {
        id: 'u-1',
        email: 'ali@example.uz',
        name: 'Ali',
        role: 'admin',
        isOwner: true,
        locale: 'ru',
        proUntil,
        coins: 500,
        xp: 1200,
        attemptsCount: 4,
        bestPercent: 95,
        bestGrade: 'A+',
      },
      { percent: 64, grade: 'B' },
    );
    expect(sessionUserSchema.parse(dto)).toEqual({
      id: 'u-1',
      email: 'ali@example.uz',
      name: 'Ali',
      role: 'admin',
      isOwner: true,
      locale: 'ru',
      proUntil: '2026-06-01T12:00:00.000Z',
      coins: 500,
      xp: 1200,
      rank: {
        key: 'notarius',
        label: 'Notarius',
        icon: 'stamp',
        minXp: 1200,
        nextMinXp: 1700,
        nextLabel: 'Advokat',
      },
      attemptsCount: 4,
      bestPercent: 95,
      bestGrade: 'A+',
      level: { percent: 64, grade: 'B' },
    });

    const fallback = toSessionUser(
      {
        id: 'u-2',
        email: null,
        name: 'Vali',
        role: 'user',
        isOwner: false,
        locale: 'de',
        proUntil: null,
        coins: 0,
        xp: 0,
        attemptsCount: 0,
        bestPercent: null,
        bestGrade: null,
      },
      null,
    );
    expect(fallback.level).toBeNull();
    expect(fallback.locale).toBe('uz');
    expect(fallback.proUntil).toBeNull();
    expect(fallback.rank).toEqual({
      key: 'talaba',
      label: 'Talaba',
      icon: 'graduation-cap',
      minXp: 0,
      nextMinXp: 200,
      nextLabel: 'Stajyor',
    });

    const emptyNameDto = toSessionUser(
      {
        id: 'u-3',
        email: null,
        name: '',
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
      null,
    );
    expect(sessionUserSchema.parse(emptyNameDto).name).toBe('');
  });
});

describe('auth route validation (422)', () => {
  it.each([
    { path: '/api/auth/register', body: {} },
    { path: '/api/auth/register', body: { name: 'A', email: 'a@b.uz', password: 'password123' } },
    {
      path: '/api/auth/register',
      body: { name: 'x'.repeat(61), email: 'a@b.uz', password: 'password123' },
    },
    {
      path: '/api/auth/register',
      body: { name: 'Ali', email: 'not-email', password: 'password123' },
    },
    { path: '/api/auth/register', body: { name: 'Ali', email: 'a@b.uz', password: 'short' } },
    {
      path: '/api/auth/register',
      body: { name: 'Ali', email: 'a@b.uz', password: 'password123', locale: 'fr' },
    },
    { path: '/api/auth/login', body: { email: 'bad', password: 'x' } },
    { path: '/api/auth/login', body: { email: 'a@b.uz', password: '' } },
    { path: '/api/auth/google', body: { credential: '   ' } },
    { path: '/api/auth/password/forgot', body: { email: 'bad-email' } },
    { path: '/api/auth/password/reset', body: { token: '', password: 'password123' } },
    { path: '/api/auth/password/reset', body: { token: 'abc', password: '123' } },
  ])('returns 422 VALIDATION_ERROR for invalid $path payload', async ({ path, body }) => {
    const { app } = makeTestApp();
    const res = await request(app).post(path).send(body);
    expect(res.status).toBe(422);
    expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
  });
});

describe('auth service edge cases (unit)', () => {
  it('rejects missing refresh token cookie on refresh', async () => {
    const { app } = makeTestApp();
    const res = await request(app).post('/api/auth/refresh');
    expect(res.status).toBe(401);
    expect(errorBody(res).error.code).toBe('UNAUTHORIZED');
  });

  it('rejects Google sign-in with wrong audience or unverified email before touching DB', async () => {
    const client: GoogleIdTokenClient = {
      verifyIdToken: vi.fn().mockResolvedValue({
        getPayload: () => ({
          iss: 'https://accounts.google.com',
          aud: 'wrong-client-id',
          sub: 'sub-1',
          email: 'a@b.uz',
          email_verified: false,
          iat: 100,
          exp: Math.floor(Date.now() / 1000) + 600,
        }),
      }),
    };
    const transaction = vi.fn();
    const db = {
      ...fakeDb(),
      transaction,
      select: vi.fn(),
    } as unknown as RootDatabase;
    const { app } = buildTestApp({
      db: { ...fakeDb(), db },
      googleVerifier: createGoogleVerifier({ clientId: 'expected-client-id', client }),
    });

    const res = await request(app).post('/api/auth/google').send({ credential: 'fake-id-token' });
    expect(res.status).toBe(401);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('logs and swallows mail transport failures on forgotPassword', async () => {
    const { logger, lines, raw } = captureLogger();
    const failingMailer: Mailer = {
      send: vi.fn().mockRejectedValue(new Error('SMTP down')),
      sendPasswordReset: vi.fn().mockRejectedValue(new Error('SMTP down')),
      close: vi.fn(),
    };

    const userId = randomUUID();
    const selectWhere = vi.fn().mockResolvedValue([
      {
        id: userId,
        email: 'ali@example.uz',
        name: 'Ali',
        role: 'user',
        isOwner: false,
        locale: 'uz',
        proUntil: null,
        coins: 0,
        xp: 0,
        attemptsCount: 0,
        bestPercent: null,
        bestGrade: null,
        passwordHash: 'hash',
        googleSub: null,
        blockedAt: null,
      },
    ]);
    const selectFrom = vi.fn().mockReturnValue({ where: selectWhere });
    const tx = {
      update: () => ({ set: () => ({ where: () => Promise.resolve() }) }),
      insert: () => ({ values: () => ({ returning: () => Promise.resolve([{ id: 'r1' }]) }) }),
    };
    const db = {
      select: vi.fn().mockReturnValue({ from: selectFrom }),
      transaction: vi.fn((work: (t: unknown) => Promise<unknown>) => work(tx)),
    } as unknown as RootDatabase;

    const service = createAuthService({
      db,
      env: {
        JWT_ACCESS_SECRET: 'test-access-secret-at-least-32-chars!!',
        ACCESS_TOKEN_TTL_MINUTES: 15,
        REFRESH_TOKEN_TTL_DAYS: 30,
        APP_URL: 'https://myhuquqpro.uz',
      },
      googleVerifier: createGoogleVerifier({}),
      mailer: failingMailer,
      logger,
    });

    await expect(service.forgotPassword({ email: 'ali@example.uz' })).resolves.toBeUndefined();
    await vi.waitFor(() => {
      expect(lines.some((l) => l.msg === 'password reset email failed')).toBe(true);
    });
    expect(raw.join('')).not.toContain('ali@example.uz');
  });

  it('dispatches reset email without waiting on slow SMTP delivery', async () => {
    const { logger } = captureLogger();
    const sendPasswordReset = vi.fn().mockImplementation(() => new Promise(() => undefined));
    const slowMailer: Mailer = {
      send: vi.fn(),
      sendPasswordReset,
      close: vi.fn(),
    };

    const userId = randomUUID();
    const selectWhere = vi.fn().mockResolvedValue([
      {
        id: userId,
        email: 'slow@example.uz',
        name: 'Slow',
        role: 'user',
        isOwner: false,
        locale: 'uz',
        proUntil: null,
        coins: 0,
        xp: 0,
        attemptsCount: 0,
        bestPercent: null,
        bestGrade: null,
        passwordHash: 'hash',
        googleSub: null,
        blockedAt: null,
      },
    ]);
    const tx = {
      update: () => ({ set: () => ({ where: () => Promise.resolve() }) }),
      insert: () => ({ values: () => ({ returning: () => Promise.resolve([{ id: 'r1' }]) }) }),
    };
    const db = {
      select: vi.fn().mockReturnValue({ from: vi.fn().mockReturnValue({ where: selectWhere }) }),
      transaction: vi.fn((work: (t: unknown) => Promise<unknown>) => work(tx)),
    } as unknown as RootDatabase;

    const service = createAuthService({
      db,
      env: {
        JWT_ACCESS_SECRET: 'test-access-secret-at-least-32-chars!!',
        ACCESS_TOKEN_TTL_MINUTES: 15,
        REFRESH_TOKEN_TTL_DAYS: 30,
        APP_URL: 'https://myhuquqpro.uz',
      },
      googleVerifier: createGoogleVerifier({}),
      mailer: slowMailer,
      logger,
    });

    await expect(service.forgotPassword({ email: 'slow@example.uz' })).resolves.toBeUndefined();
    expect(sendPasswordReset).toHaveBeenCalledTimes(1);
  });
});
