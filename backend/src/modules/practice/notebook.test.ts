import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import type { AuthUser } from '../../core/auth/active-user.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import { ACCESS_COOKIE_NAME, DEV_JWT_ACCESS_SECRET } from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import {
  notebookDeleteQuerySchema,
  notebookGetQuerySchema,
  notebookQuestionParamsSchema,
} from './notebook.schema.js';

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

describe('notebook schemas (unit)', () => {
  it('validates query and params schemas', () => {
    expect(notebookGetQuerySchema.parse({})).toEqual({ tab: 'wrong', page: 1, size: 50 });
    expect(notebookGetQuerySchema.parse({ tab: 'saved', page: '2', size: '10' })).toEqual({
      tab: 'saved',
      page: 2,
      size: 10,
    });
    expect(notebookGetQuerySchema.safeParse({ tab: 'other' }).success).toBe(false);
    expect(notebookGetQuerySchema.safeParse({ page: 0 }).success).toBe(false);
    expect(notebookGetQuerySchema.safeParse({ page: 10_001 }).success).toBe(false);
    expect(notebookGetQuerySchema.safeParse({ size: 0 }).success).toBe(false);
    expect(notebookGetQuerySchema.safeParse({ size: 51 }).success).toBe(false);
    expect(notebookGetQuerySchema.safeParse({ page: 'abc' }).success).toBe(false);

    expect(notebookDeleteQuerySchema.parse({ tab: 'wrong' })).toEqual({ tab: 'wrong' });
    expect(notebookDeleteQuerySchema.safeParse({}).success).toBe(false);
    expect(notebookDeleteQuerySchema.safeParse({ tab: 'bad' }).success).toBe(false);

    expect(notebookQuestionParamsSchema.parse({ questionId: ' q_1 ' })).toEqual({
      questionId: 'q_1',
    });
    expect(notebookQuestionParamsSchema.safeParse({ questionId: '   ' }).success).toBe(false);
    expect(notebookQuestionParamsSchema.safeParse({ questionId: 'x'.repeat(129) }).success).toBe(
      false,
    );
  });
});

describe('notebook routes auth & validation (unit)', () => {
  it('returns 401 UNAUTHORIZED for guests on all notebook routes', async () => {
    const { app } = buildTestApp({ db: { ...fakeDb(), db: fakeRootDb() } });

    const r1 = await request(app).get('/api/me/notebook?tab=wrong');
    const r2 = await request(app).put('/api/me/notebook/saved/q_1');
    const r3 = await request(app).delete('/api/me/notebook/saved/q_1');
    const r4 = await request(app).delete('/api/me/notebook/wrong/q_1');
    const r5 = await request(app).delete('/api/me/notebook?tab=wrong');

    for (const res of [r1, r2, r3, r4, r5]) {
      expect(res.status).toBe(401);
      expect(errorBody(res).error.code).toBe('UNAUTHORIZED');
    }
  });

  it('returns 422 VALIDATION_ERROR for invalid tab, pagination, or questionId', async () => {
    const { app } = buildTestApp({ db: { ...fakeDb(), db: fakeRootDb(makeAuthUser()) } });
    const cookie = await signUserCookie();

    for (const url of [
      '/api/me/notebook?tab=other',
      '/api/me/notebook?page=0',
      '/api/me/notebook?size=51',
    ]) {
      const badGet = await request(app).get(url).set('Cookie', cookie);
      expect(badGet.status).toBe(422);
      expect(errorBody(badGet).error.code).toBe('VALIDATION_ERROR');
    }

    const missingDeleteTab = await request(app).delete('/api/me/notebook').set('Cookie', cookie);
    expect(missingDeleteTab.status).toBe(422);
    expect(errorBody(missingDeleteTab).error.code).toBe('VALIDATION_ERROR');

    const longId = 'q'.repeat(129);
    const badParam = await request(app)
      .put(`/api/me/notebook/saved/${longId}`)
      .set('Cookie', cookie);
    expect(badParam.status).toBe(422);
    expect(errorBody(badParam).error.code).toBe('VALIDATION_ERROR');
  });
});
