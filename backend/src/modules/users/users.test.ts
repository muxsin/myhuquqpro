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
import { updateMeBodySchema } from './users.schema.js';
import { assertNotOwnerTarget, createUsersService } from './users.service.js';

const ACTIVE_USER_ID = '01950000-0000-7000-8000-000000000001';

function makeAuthUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: ACTIVE_USER_ID,
    email: 'ali@example.uz',
    name: 'Ali',
    role: 'user',
    isOwner: false,
    locale: 'uz',
    proUntil: null,
    coins: 10,
    xp: 20,
    attemptsCount: 1,
    bestPercent: 80,
    bestGrade: 'B',
    ...overrides,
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

async function signUserCookie(userId = ACTIVE_USER_ID, role: 'user' | 'admin' = 'user') {
  const token = await signAccessToken(
    { sub: userId, role },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

describe('updateMeBodySchema', () => {
  it('accepts empty object, partial fields, and trims name while stripping unknown fields', () => {
    expect(updateMeBodySchema.parse({})).toEqual({});
    expect(
      updateMeBodySchema.parse({
        name: '  Ali Valiyev  ',
        locale: 'ru',
        role: 'admin',
        isOwner: true,
        coins: 9999,
      }),
    ).toEqual({
      name: 'Ali Valiyev',
      locale: 'ru',
    });
  });

  it.each([
    { name: 'A' },
    { name: '   ' },
    { name: 'x'.repeat(61) },
    { name: 123 },
    { locale: 'fr' },
    { locale: '' },
    { locale: null },
  ])('rejects invalid payload %j', (payload) => {
    expect(updateMeBodySchema.safeParse(payload).success).toBe(false);
  });
});

describe('assertNotOwnerTarget', () => {
  it('throws 403 FORBIDDEN for owner targets and passes for non-owners', () => {
    expect(() => {
      assertNotOwnerTarget({ isOwner: false });
    }).not.toThrow();

    let caught: unknown;
    try {
      assertNotOwnerTarget({ isOwner: true });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AppError);
    expect((caught as AppError).code).toBe('FORBIDDEN');
    expect((caught as AppError).status).toBe(403);
  });
});

describe('users service (unit)', () => {
  it('returns SessionUser on getMe and no-op updateMe without querying DB', async () => {
    const db = fakeRootDb();
    const service = createUsersService({ db });
    const user = makeAuthUser({ proUntil: new Date('2026-12-01T00:00:00.000Z') });

    const me = service.getMe(user);
    expect(me.id).toBe(ACTIVE_USER_ID);
    expect(me.proUntil).toBe('2026-12-01T00:00:00.000Z');

    const unchanged = await service.updateMe(user, {});
    expect(unchanged).toEqual(me);
  });

  it('throws UNAUTHORIZED when updateActiveUserProfile returns no row', async () => {
    const returning = vi.fn().mockResolvedValue([]);
    const where = vi.fn().mockReturnValue({ returning });
    const set = vi.fn().mockReturnValue({ where });
    const update = vi.fn().mockReturnValue({ set });
    const db = { update } as unknown as RootDatabase;

    const service = createUsersService({ db });
    await expect(service.updateMe(makeAuthUser(), { name: 'New Name' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  });
});

describe('users routes auth & validation (unit)', () => {
  it('returns 401 UNAUTHORIZED for guests on GET /api/auth/me and PATCH /api/me', async () => {
    const { app } = buildTestApp({ db: { ...fakeDb(), db: fakeRootDb() } });

    const meRes = await request(app).get('/api/auth/me');
    expect(meRes.status).toBe(401);
    expect(errorBody(meRes).error.code).toBe('UNAUTHORIZED');

    const patchRes = await request(app).patch('/api/me').send({ name: 'X' });
    expect(patchRes.status).toBe(401);
    expect(errorBody(patchRes).error.code).toBe('UNAUTHORIZED');
  });

  it('returns 200 on GET /api/auth/me and 422 on invalid PATCH /api/me for authenticated user', async () => {
    const user = makeAuthUser();
    const { app } = buildTestApp({ db: { ...fakeDb(), db: fakeRootDb(user) } });
    const cookie = await signUserCookie();

    const meRes = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(meRes.status).toBe(200);
    expect(meRes.headers['cache-control']).toContain('no-store');
    expect(meRes.body).toMatchObject({ id: ACTIVE_USER_ID, name: 'Ali', locale: 'uz' });

    const badNameRes = await request(app)
      .patch('/api/me')
      .set('Cookie', cookie)
      .send({ name: ' A ' });
    expect(badNameRes.status).toBe(422);
    expect(errorBody(badNameRes).error.code).toBe('VALIDATION_ERROR');

    const badLocaleRes = await request(app)
      .patch('/api/me')
      .set('Cookie', cookie)
      .send({ locale: 'es' });
    expect(badLocaleRes.status).toBe(422);
    expect(errorBody(badLocaleRes).error.code).toBe('VALIDATION_ERROR');
  });
});
