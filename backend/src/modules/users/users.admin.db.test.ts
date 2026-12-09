import { eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { insertUser } from '../../../tests/helpers/db-fixtures.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { issueRefreshToken } from '../../core/auth/refresh.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import {
  ACCESS_COOKIE_NAME,
  DEFAULT_APP_URL,
  DEV_JWT_ACCESS_SECRET,
  REFRESH_COOKIE_NAME,
} from '../../core/config/constants.js';
import { refreshTokens, users } from '../../core/db/schema/accounts.js';
import { auditLog } from '../../core/db/schema/audit.js';
import { adminUserListSchema, adminUserSchema } from './users.admin.schema.js';
import { createUsersAdminService } from './users.admin.service.js';

const t = useTestDb();

const MISSING_ID = '019a0000-0000-7000-8000-0000000000ff';
const XSS = '<script>alert(1)</script>';

async function cookieFor(userId: string, role: 'admin' | 'user') {
  const token = await signAccessToken(
    { sub: userId, role },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

async function auditCount(): Promise<number> {
  return (await t.db.select().from(auditLog)).length;
}

async function setup() {
  const admin = await insertUser(t.db, { name: 'Admin', email: 'admin@x.uz', role: 'admin' });
  const owner = await insertUser(t.db, {
    name: 'Owner',
    email: 'owner@x.uz',
    role: 'admin',
    isOwner: true,
  });
  const user = await insertUser(t.db, { name: 'Ali Valiyev', email: 'ali@x.uz' });
  const { app } = buildTestApp({ db: t.handle });
  return { app, admin, owner, user, cookie: await cookieFor(admin.id, 'admin') };
}

function post(app: Parameters<typeof request>[0], path: string, cookie: string) {
  return request(app).post(path).set('Cookie', cookie).set('Origin', DEFAULT_APP_URL);
}

describe('admin users guards (postgres)', () => {
  it('answers 401 for guests, 403 for users and for writes without a same Origin', async () => {
    const { app, admin, user, cookie } = await setup();
    const userCookie = await cookieFor(user.id, 'user');
    const writes = [
      `/api/admin/users/${user.id}/block`,
      `/api/admin/users/${user.id}/unblock`,
      `/api/admin/users/${user.id}/pro`,
    ];

    expect((await request(app).get('/api/admin/users')).status).toBe(401);
    expect((await request(app).get('/api/admin/users').set('Cookie', userCookie)).status).toBe(403);
    for (const path of writes) {
      expect((await request(app).post(path).set('Origin', DEFAULT_APP_URL)).status).toBe(401);
      expect((await post(app, path, userCookie).send({ action: 'grant', days: 1 })).status).toBe(
        403,
      );
      expect((await request(app).post(path).set('Cookie', cookie)).status).toBe(403);
      const foreign = await request(app)
        .post(path)
        .set('Cookie', cookie)
        .set('Origin', 'https://evil.example')
        .send({ action: 'grant', days: 1 });
      expect(foreign.status).toBe(403);
    }

    const [row] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(row?.blockedAt).toBeNull();
    expect(row?.proUntil).toBeNull();
    expect(await auditCount()).toBe(0);
    expect(admin.id).toBeDefined();
  });
});

describe('GET /api/admin/users (postgres)', () => {
  it('searches name or email, filters by role and status, pages, and skips deleted users', async () => {
    const { app, cookie } = await setup();
    await insertUser(t.db, { name: 'Blocked Bob', email: 'bob@x.uz', blockedAt: new Date() });
    await insertUser(t.db, { name: 'Gone', email: 'gone@x.uz', deletedAt: new Date() });
    await insertUser(t.db, { name: XSS, email: 'xss@x.uz' });
    await insertUser(t.db, { name: '50% off_sale', email: 'promo@x.uz' });

    const all = adminUserListSchema.parse(
      (await request(app).get('/api/admin/users').set('Cookie', cookie)).body,
    );
    expect(all.total).toBe(6);
    expect(all.page).toBe(1);
    expect(all.size).toBe(20);
    expect(all.items.some((u) => u.email === 'gone@x.uz')).toBe(false);
    expect(all.items.find((u) => u.email === 'xss@x.uz')?.name).toBe(XSS);

    const byName = adminUserListSchema.parse(
      (await request(app).get('/api/admin/users?q=valI').set('Cookie', cookie)).body,
    );
    expect(byName.items.map((u) => u.email)).toEqual(['ali@x.uz']);

    const byEmail = adminUserListSchema.parse(
      (await request(app).get('/api/admin/users?q=OWNER@').set('Cookie', cookie)).body,
    );
    expect(byEmail.items.map((u) => u.isOwner)).toEqual([true]);

    const wildcard = adminUserListSchema.parse(
      (await request(app).get('/api/admin/users?q=%25_').set('Cookie', cookie)).body,
    );
    expect(wildcard.total).toBe(0);
    const literal = adminUserListSchema.parse(
      (await request(app).get('/api/admin/users?q=f_s').set('Cookie', cookie)).body,
    );
    expect(literal.items.map((u) => u.email)).toEqual(['promo@x.uz']);

    const sqlish = await request(app)
      .get(`/api/admin/users?q=${encodeURIComponent("' or 1=1 --")}`)
      .set('Cookie', cookie);
    expect(adminUserListSchema.parse(sqlish.body).total).toBe(0);

    const admins = adminUserListSchema.parse(
      (await request(app).get('/api/admin/users?role=admin').set('Cookie', cookie)).body,
    );
    expect(admins.total).toBe(2);

    const blocked = adminUserListSchema.parse(
      (await request(app).get('/api/admin/users?status=blocked').set('Cookie', cookie)).body,
    );
    expect(blocked.items.map((u) => [u.email, u.status])).toEqual([['bob@x.uz', 'blocked']]);

    const active = adminUserListSchema.parse(
      (await request(app).get('/api/admin/users?status=active').set('Cookie', cookie)).body,
    );
    expect(active.total).toBe(5);

    const page2 = adminUserListSchema.parse(
      (await request(app).get('/api/admin/users?page=2&size=4').set('Cookie', cookie)).body,
    );
    expect(page2.items).toHaveLength(2);
    expect(page2.total).toBe(6);
  });

  it('answers 422 for bad queries', async () => {
    const { app, cookie } = await setup();
    for (const query of [
      'q=a',
      `q=${'a'.repeat(101)}`,
      'role=owner',
      'status=deleted',
      'size=51',
      'size=0',
      'page=0',
      'page=abc',
    ]) {
      const res = await request(app).get(`/api/admin/users?${query}`).set('Cookie', cookie);
      expect(res.status, query).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }
  });
});

describe('POST /api/admin/users/:id/block and /unblock (postgres)', () => {
  it('blocks, revokes every refresh family, locks the user out at once and audits once', async () => {
    const { app, admin, user, cookie } = await setup();
    const a = await issueRefreshToken(t.db, { userId: user.id });
    const b = await issueRefreshToken(t.db, { userId: user.id });
    const userCookie = await cookieFor(user.id, 'user');
    expect((await request(app).get('/api/auth/me').set('Cookie', userCookie)).status).toBe(200);

    const res = await post(app, `/api/admin/users/${user.id}/block`, cookie);
    expect(res.status).toBe(200);
    const body = adminUserSchema.parse(res.body);
    expect(body.status).toBe('blocked');
    expect(body.blockedAt).not.toBeNull();

    const tokens = await t.db.select().from(refreshTokens).where(eq(refreshTokens.userId, user.id));
    expect(tokens).toHaveLength(2);
    expect(tokens.every((row) => row.revokedAt !== null)).toBe(true);

    expect((await request(app).get('/api/auth/me').set('Cookie', userCookie)).status).toBe(401);
    for (const token of [a.token, b.token]) {
      const refresh = await request(app)
        .post('/api/auth/refresh')
        .set('Origin', DEFAULT_APP_URL)
        .set('Cookie', `${REFRESH_COOKIE_NAME}=${token}`);
      expect(refresh.status).toBe(401);
    }

    const audits = await t.db.select().from(auditLog);
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      actorId: admin.id,
      action: 'user.block',
      entity: 'user',
      entityId: user.id,
      before: { blockedAt: null },
    });

    const again = await post(app, `/api/admin/users/${user.id}/block`, cookie);
    expect(again.status).toBe(409);
    expect(errorBody(again).error.code).toBe('CONFLICT');
    expect(await auditCount()).toBe(1);
  });

  it('lets exactly one of many concurrent block requests win', async () => {
    const { app, user, cookie } = await setup();
    const results = await Promise.all(
      Array.from({ length: 6 }, () => post(app, `/api/admin/users/${user.id}/block`, cookie)),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([200, 409, 409, 409, 409, 409]);
    expect(await auditCount()).toBe(1);
  });

  it('refuses to block self or the owner, and answers 404 and 422', async () => {
    const { app, admin, owner, cookie } = await setup();

    const self = await post(app, `/api/admin/users/${admin.id}/block`, cookie);
    expect(self.status).toBe(403);
    expect(errorBody(self).error.code).toBe('FORBIDDEN');

    const ownerRes = await post(app, `/api/admin/users/${owner.id}/block`, cookie);
    expect(ownerRes.status).toBe(403);
    expect(errorBody(ownerRes).error.code).toBe('FORBIDDEN');

    const ownerCookie = await cookieFor(owner.id, 'admin');
    expect((await post(app, `/api/admin/users/${owner.id}/block`, ownerCookie)).status).toBe(403);

    const deleted = await insertUser(t.db, { email: 'del@x.uz', deletedAt: new Date() });
    for (const id of [MISSING_ID, deleted.id]) {
      expect((await post(app, `/api/admin/users/${id}/block`, cookie)).status).toBe(404);
      expect((await post(app, `/api/admin/users/${id}/unblock`, cookie)).status).toBe(404);
    }
    expect((await post(app, '/api/admin/users/not-a-uuid/block', cookie)).status).toBe(422);

    const rows = await t.db.select().from(users);
    expect(rows.every((row) => row.blockedAt === null)).toBe(true);
    expect(await auditCount()).toBe(0);
  });

  it('unblocks a blocked user once and answers 409 when not blocked', async () => {
    const blockedAt = new Date('2026-11-01T00:00:00.000Z');
    const { app, cookie } = await setup();
    const target = await insertUser(t.db, { email: 'b@x.uz', blockedAt });

    const res = await post(app, `/api/admin/users/${target.id}/unblock`, cookie);
    expect(res.status).toBe(200);
    expect(adminUserSchema.parse(res.body)).toMatchObject({ status: 'active', blockedAt: null });

    const [audit] = await t.db.select().from(auditLog);
    expect(audit).toMatchObject({
      action: 'user.unblock',
      entityId: target.id,
      before: { blockedAt: blockedAt.toISOString() },
      after: { blockedAt: null },
    });

    const again = await post(app, `/api/admin/users/${target.id}/unblock`, cookie);
    expect(again.status).toBe(409);
    expect(await auditCount()).toBe(1);
  });

  it('rolls back the block, session revocation and audit when the transaction fails', async () => {
    const admin = await insertUser(t.db, { email: 'a@x.uz', role: 'admin' });
    const user = await insertUser(t.db, { email: 'u@x.uz' });
    await issueRefreshToken(t.db, { userId: user.id });
    const service = createUsersAdminService({
      db: t.db,
      onBeforeCommit: () => Promise.reject(new Error('boom')),
    });

    await expect(service.block(user.id, { actorId: admin.id, ip: null })).rejects.toThrow('boom');

    const [row] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(row?.blockedAt).toBeNull();
    const tokens = await t.db.select().from(refreshTokens).where(eq(refreshTokens.userId, user.id));
    expect(tokens.every((token) => token.revokedAt === null)).toBe(true);
    expect(await auditCount()).toBe(0);
  });
});
