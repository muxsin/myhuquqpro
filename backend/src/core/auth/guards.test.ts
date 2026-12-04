import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME } from '../config/constants.js';
import { createErrorHandler } from '../http/error-handler.js';
import { createAuthGuards, getAuthUser } from './guards.js';
import type { AuthUser } from './guards.js';
import { signAccessToken } from './tokens.js';

const SECRET = 'test-access-secret-at-least-32-chars!!';
const NOW = new Date('2026-01-01T00:00:00Z');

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

function makeApp(loadActiveUser: (id: string) => Promise<AuthUser | undefined>, now = () => NOW) {
  const app = express();
  app.use(cookieParser());
  const guards = createAuthGuards({
    jwtAccessSecret: SECRET,
    cookieSecure: false,
    loadActiveUser,
    now,
  });

  app.get('/protected', guards.requireAuth, (req, res) => {
    res.json({ user: getAuthUser(req) });
  });
  app.get('/admin-chain', guards.requireAuth, guards.requireAdmin, (req, res) => {
    res.json({ user: getAuthUser(req) });
  });
  app.get('/admin-direct', guards.requireAdmin, (req, res) => {
    res.json({ user: getAuthUser(req) });
  });
  app.get('/public', guards.optionalAuth, (req, res) => {
    res.json({ user: req.user ?? null });
  });
  app.get('/helper-check', (req, res) => {
    res.json({ user: getAuthUser(req) });
  });

  app.use(createErrorHandler(captureLogger('warn').logger));
  return app;
}

describe('auth guards', () => {
  it('allows an active user on requireAuth and attaches req.user', async () => {
    const user = makeUser();
    const token = await signAccessToken(
      { sub: user.id, role: 'user' },
      { secret: SECRET, now: NOW },
    );
    const loadActiveUser = vi.fn().mockResolvedValue(user);
    const app = makeApp(loadActiveUser);

    const res = await request(app)
      .get('/protected')
      .set('Cookie', `${ACCESS_COOKIE_NAME}=${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: { ...user, proUntil: null } });
    expect(loadActiveUser).toHaveBeenCalledWith(user.id);
  });

  it('rejects missing access cookie with 401 without clearing cookies', async () => {
    const app = makeApp(vi.fn());
    const res = await request(app).get('/protected');
    expect(res.status).toBe(401);
    expect(errorBody(res).error.code).toBe('UNAUTHORIZED');
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('rejects invalid or expired access token with 401 and clears only mhp_access', async () => {
    const app = makeApp(vi.fn(), () => new Date(NOW.getTime() + 20 * 60_000));
    const expired = await signAccessToken(
      { sub: randomUUID(), role: 'user' },
      { secret: SECRET, now: NOW },
    );

    for (const badCookie of [expired, 'not-a-jwt']) {
      const res = await request(app)
        .get('/protected')
        .set('Cookie', `${ACCESS_COOKIE_NAME}=${badCookie}`);
      expect(res.status).toBe(401);
      const cookies = res.headers['set-cookie'] as unknown as string[];
      expect(cookies).toHaveLength(1);
      expect(cookies[0]).toContain(`${ACCESS_COOKIE_NAME}=;`);
      expect(cookies.join('')).not.toContain(REFRESH_COOKIE_NAME);
    }
  });

  it('rejects non-uuid sub and inactive users with 401 and clears both auth cookies', async () => {
    const nonUuidToken = await signAccessToken(
      { sub: 'not-a-uuid', role: 'user' },
      { secret: SECRET, now: NOW },
    );
    const validUserId = randomUUID();
    const activeToken = await signAccessToken(
      { sub: validUserId, role: 'user' },
      { secret: SECRET, now: NOW },
    );
    const app = makeApp(vi.fn().mockResolvedValue(undefined));

    for (const token of [nonUuidToken, activeToken]) {
      const res = await request(app)
        .get('/protected')
        .set('Cookie', `${ACCESS_COOKIE_NAME}=${token}`);
      expect(res.status).toBe(401);
      const cookies = res.headers['set-cookie'] as unknown as string[];
      expect(cookies).toHaveLength(2);
      expect(cookies[0]).toContain(`${ACCESS_COOKIE_NAME}=;`);
      expect(cookies[1]).toContain(`${REFRESH_COOKIE_NAME}=;`);
    }
  });

  it('enforces requireAdmin (401 guest, 403 user, 200 admin) both chained and standalone', async () => {
    const normalUser = makeUser({ role: 'user' });
    const adminUser = makeUser({ role: 'admin', isOwner: true });
    const usersById = new Map<string, AuthUser>([
      [normalUser.id, normalUser],
      [adminUser.id, adminUser],
    ]);
    const app = makeApp((id) => Promise.resolve(usersById.get(id)));

    const userToken = await signAccessToken(
      { sub: normalUser.id, role: 'admin' },
      { secret: SECRET, now: NOW },
    );
    const adminToken = await signAccessToken(
      { sub: adminUser.id, role: 'admin' },
      { secret: SECRET, now: NOW },
    );

    for (const path of ['/admin-chain', '/admin-direct']) {
      expect((await request(app).get(path)).status).toBe(401);

      const userRes = await request(app)
        .get(path)
        .set('Cookie', `${ACCESS_COOKIE_NAME}=${userToken}`);
      expect(userRes.status).toBe(403);
      expect(errorBody(userRes).error.code).toBe('FORBIDDEN');

      const adminRes = await request(app)
        .get(path)
        .set('Cookie', `${ACCESS_COOKIE_NAME}=${adminToken}`);
      expect(adminRes.status).toBe(200);
      expect(adminRes.body).toMatchObject({ user: { id: adminUser.id, role: 'admin' } });
    }
  });

  it('allows guests and active users on optionalAuth and clears cookies for inactive users', async () => {
    const activeUser = makeUser();
    const inactiveId = randomUUID();
    const app = makeApp((id) => Promise.resolve(id === activeUser.id ? activeUser : undefined));

    const guestRes = await request(app).get('/public');
    expect(guestRes.status).toBe(200);
    expect(guestRes.body).toEqual({ user: null });

    const activeToken = await signAccessToken(
      { sub: activeUser.id, role: 'user' },
      { secret: SECRET, now: NOW },
    );
    const userRes = await request(app)
      .get('/public')
      .set('Cookie', `${ACCESS_COOKIE_NAME}=${activeToken}`);
    expect(userRes.status).toBe(200);
    expect(userRes.body).toMatchObject({ user: { id: activeUser.id } });

    const inactiveToken = await signAccessToken(
      { sub: inactiveId, role: 'user' },
      { secret: SECRET, now: NOW },
    );
    const blockedRes = await request(app)
      .get('/public')
      .set('Cookie', `${ACCESS_COOKIE_NAME}=${inactiveToken}`);
    expect(blockedRes.status).toBe(200);
    expect(blockedRes.body).toEqual({ user: null });
    const cookies = blockedRes.headers['set-cookie'] as unknown as string[];
    expect(cookies).toHaveLength(2);
  });

  it('propagates unexpected database errors as 500 rather than 401', async () => {
    const app = makeApp(vi.fn().mockRejectedValue(new Error('db offline')));
    const token = await signAccessToken(
      { sub: randomUUID(), role: 'user' },
      { secret: SECRET, now: NOW },
    );
    const res = await request(app)
      .get('/protected')
      .set('Cookie', `${ACCESS_COOKIE_NAME}=${token}`);
    expect(res.status).toBe(500);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('throws UNAUTHORIZED from getAuthUser when req.user is missing', async () => {
    const app = makeApp(vi.fn());
    const res = await request(app).get('/helper-check');
    expect(res.status).toBe(401);
  });
});
