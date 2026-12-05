import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import type { AuthUser } from '../../core/auth/active-user.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import { ACCESS_COOKIE_NAME, DEV_JWT_ACCESS_SECRET } from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import { resultsQuerySchema } from './results.schema.js';
import { decodeResultsCursor, encodeResultsCursor } from './results.service.js';

const ACTIVE_USER_ID = '01950000-0000-7000-8000-000000000001';

function makeAuthUser(): AuthUser {
  return {
    id: ACTIVE_USER_ID,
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
  };
}

function fakeRootDb(activeUser?: AuthUser): RootDatabase {
  const selectWhere = vi.fn().mockResolvedValue(activeUser ? [activeUser] : []);
  const selectFrom = vi.fn().mockReturnValue({ where: selectWhere });
  const select = vi.fn().mockReturnValue({ from: selectFrom });
  return {
    ...fakeDb(),
    transaction: vi.fn(),
    select,
  } as unknown as RootDatabase;
}

async function signUserCookie() {
  const token = await signAccessToken(
    { sub: ACTIVE_USER_ID, role: 'user' },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

describe('results cursor helpers & schema (unit)', () => {
  it('roundtrips valid cursor and rejects malformed cursors with 422 VALIDATION_ERROR', () => {
    const payload = {
      finishedAt: '2026-12-04T12:00:00.123456Z',
      id: '01950000-0000-7000-8000-000000000099',
    };
    const encoded = encodeResultsCursor(payload);
    expect(decodeResultsCursor(encoded)).toEqual(payload);

    const invalidJson = Buffer.from('{bad', 'utf8').toString('base64url');
    const invalidFields = Buffer.from(
      JSON.stringify({ finishedAt: 'not-date', id: 'not-uuid' }),
      'utf8',
    ).toString('base64url');

    for (const bad of ['!!!', invalidJson, invalidFields]) {
      expect(() => decodeResultsCursor(bad)).toThrow(AppError);
      try {
        decodeResultsCursor(bad);
      } catch (err) {
        expect((err as AppError).code).toBe('VALIDATION_ERROR');
      }
    }

    expect(resultsQuerySchema.safeParse({ cursor: '' }).success).toBe(false);
    expect(resultsQuerySchema.safeParse({ cursor: 'x'.repeat(257) }).success).toBe(false);
    expect(resultsQuerySchema.parse({})).toEqual({});
  });
});

describe('GET /api/me/results auth & validation (unit)', () => {
  it('returns 401 UNAUTHORIZED for guests', async () => {
    const { app } = buildTestApp({ db: { ...fakeDb(), db: fakeRootDb() } });
    const res = await request(app).get('/api/me/results');
    expect(res.status).toBe(401);
    expect(errorBody(res).error.code).toBe('UNAUTHORIZED');
  });

  it('returns 422 VALIDATION_ERROR for malformed cursor', async () => {
    const { app } = buildTestApp({ db: { ...fakeDb(), db: fakeRootDb(makeAuthUser()) } });
    const cookie = await signUserCookie();

    const res = await request(app).get('/api/me/results?cursor=not-valid').set('Cookie', cookie);
    expect(res.status).toBe(422);
    expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
  });
});
