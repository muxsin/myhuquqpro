import cookieParser from 'cookie-parser';
import { eq } from 'drizzle-orm';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { insertUser } from '../../../tests/helpers/db-fixtures.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME } from '../config/constants.js';
import { users } from '../db/schema/accounts.js';
import { createErrorHandler } from '../http/error-handler.js';
import { createAuthGuards, getAuthUser } from './guards.js';
import { signAccessToken } from './tokens.js';

const t = useTestDb();
const SECRET = 'db-test-access-secret-at-least-32-chars';

function buildGuardApp() {
  const app = express();
  app.use(cookieParser());
  const guards = createAuthGuards({
    db: t.db,
    jwtAccessSecret: SECRET,
    cookieSecure: true,
  });

  app.get('/me', guards.requireAuth, (req, res) => {
    res.json({ user: getAuthUser(req) });
  });
  app.get('/admin', guards.requireAuth, guards.requireAdmin, (req, res) => {
    res.json({ ok: true, id: getAuthUser(req).id });
  });
  app.use(createErrorHandler(captureLogger('warn').logger));
  return app;
}

describe('auth guards (postgres)', () => {
  it('loads active user from Postgres without passwordHash and enforces live role', async () => {
    const user = await insertUser(t.db, {
      email: 'guard@example.uz',
      passwordHash: '$argon2id$secret',
      role: 'admin',
      isOwner: true,
    });
    const token = await signAccessToken({ sub: user.id, role: 'admin' }, { secret: SECRET });
    const app = buildGuardApp();

    const okRes = await request(app).get('/admin').set('Cookie', `${ACCESS_COOKIE_NAME}=${token}`);
    expect(okRes.status).toBe(200);

    const meRes = await request(app).get('/me').set('Cookie', `${ACCESS_COOKIE_NAME}=${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body).toMatchObject({ user: { id: user.id, email: 'guard@example.uz' } });
    expect((meRes.body as { user: Record<string, unknown> }).user).not.toHaveProperty(
      'passwordHash',
    );

    await t.db.update(users).set({ role: 'user' }).where(eq(users.id, user.id));
    const demotedRes = await request(app)
      .get('/admin')
      .set('Cookie', `${ACCESS_COOKIE_NAME}=${token}`);
    expect(demotedRes.status).toBe(403);
  });

  it('rejects blocked and soft-deleted users immediately and clears auth cookies', async () => {
    const blocked = await insertUser(t.db, { email: 'blocked@example.uz' });
    const deleted = await insertUser(t.db, { email: 'deleted@example.uz' });
    const blockedToken = await signAccessToken(
      { sub: blocked.id, role: 'user' },
      { secret: SECRET },
    );
    const deletedToken = await signAccessToken(
      { sub: deleted.id, role: 'user' },
      { secret: SECRET },
    );
    const app = buildGuardApp();

    await t.db.update(users).set({ blockedAt: new Date() }).where(eq(users.id, blocked.id));
    await t.db.update(users).set({ deletedAt: new Date() }).where(eq(users.id, deleted.id));

    for (const token of [blockedToken, deletedToken]) {
      const res = await request(app).get('/me').set('Cookie', `${ACCESS_COOKIE_NAME}=${token}`);
      expect(res.status).toBe(401);
      const cookies = res.headers['set-cookie'] as unknown as string[];
      expect(cookies).toHaveLength(2);
      expect(cookies.join(';')).toContain(`${ACCESS_COOKIE_NAME}=;`);
      expect(cookies.join(';')).toContain(`${REFRESH_COOKIE_NAME}=;`);
    }
  });
});
