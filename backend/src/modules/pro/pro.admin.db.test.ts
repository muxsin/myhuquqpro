import { eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { insertProCode, insertUser } from '../../../tests/helpers/db-fixtures.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import {
  ACCESS_COOKIE_NAME,
  DEFAULT_APP_URL,
  DEV_JWT_ACCESS_SECRET,
  MS_PER_DAY,
} from '../../core/config/constants.js';
import { auditLog } from '../../core/db/schema/audit.js';
import { proCodes } from '../../core/db/schema/pro.js';
import { hashProCode } from './pro-code.js';
import {
  adminCreatedProCodeSchema,
  adminProCodeListSchema,
  adminProCodeSchema,
} from './pro.admin.schema.js';
import { createProAdminService } from './pro.admin.service.js';

const t = useTestDb();

const NOW = new Date('2026-06-01T12:00:00.000Z');
const MISSING_ID = '019a0000-0000-7000-8000-0000000000ff';
const XSS = '<img src=x onerror=alert(1)>';

async function cookieFor(userId: string, role: 'admin' | 'user') {
  const token = await signAccessToken(
    { sub: userId, role },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

async function setup() {
  const admin = await insertUser(t.db, { email: 'admin@x.uz', role: 'admin' });
  const user = await insertUser(t.db, { email: 'user@x.uz' });
  const captured = buildTestApp({ db: t.handle, now: () => NOW });
  return {
    ...captured,
    admin,
    user,
    cookie: await cookieFor(admin.id, 'admin'),
    userCookie: await cookieFor(user.id, 'user'),
  };
}

function post(app: Parameters<typeof request>[0], path: string, cookie: string) {
  return request(app).post(path).set('Cookie', cookie).set('Origin', DEFAULT_APP_URL);
}

describe('admin pro codes guards (postgres)', () => {
  it('answers 401 for guests, 403 for users and for writes without a same Origin', async () => {
    const { app, cookie, userCookie } = await setup();
    const code = await insertProCode(t.db);

    expect((await request(app).get('/api/admin/pro-codes')).status).toBe(401);
    expect((await request(app).get('/api/admin/pro-codes').set('Cookie', userCookie)).status).toBe(
      403,
    );
    for (const path of ['/api/admin/pro-codes', `/api/admin/pro-codes/${code.id}/revoke`]) {
      expect((await request(app).post(path).set('Origin', DEFAULT_APP_URL)).status).toBe(401);
      expect((await post(app, path, userCookie)).status).toBe(403);
      expect((await request(app).post(path).set('Cookie', cookie)).status).toBe(403);
      const foreign = await request(app)
        .post(path)
        .set('Cookie', cookie)
        .set('Origin', 'https://evil.example');
      expect(foreign.status).toBe(403);
    }

    expect(await t.db.select().from(proCodes)).toHaveLength(1);
    expect(await t.db.select().from(auditLog)).toHaveLength(0);
  });
});

describe('POST /api/admin/pro-codes (postgres)', () => {
  it('creates a 30-day single-use code by default and shows the plaintext only once', async () => {
    const { app, admin, cookie, raw } = await setup();

    const res = await post(app, '/api/admin/pro-codes', cookie).send({});
    expect(res.status).toBe(201);
    const created = adminCreatedProCodeSchema.parse(res.body);
    expect(created).toMatchObject({
      durationDays: 30,
      maxUses: 1,
      usesCount: 0,
      expiresAt: null,
      note: null,
      state: 'active',
      revokedAt: null,
    });
    expect(created.codeHint).toBe(created.code.replace(/-/g, '').slice(-4));

    const [row] = await t.db.select().from(proCodes).where(eq(proCodes.id, created.id));
    expect(row?.codeHash).toBe(hashProCode(created.code));
    expect(row?.createdBy).toBe(admin.id);

    const audits = await t.db.select().from(auditLog);
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      actorId: admin.id,
      action: 'pro_code.create',
      entity: 'pro_code',
      entityId: created.id,
    });

    const list = await request(app).get('/api/admin/pro-codes').set('Cookie', cookie);
    const auditRes = await request(app).get('/api/admin/audit-log').set('Cookie', cookie);
    const plain = created.code.replace(/-/g, '');
    for (const text of [
      JSON.stringify(list.body),
      JSON.stringify(auditRes.body),
      JSON.stringify(audits),
      raw.join(''),
    ]) {
      expect(text).not.toContain(created.code);
      expect(text).not.toContain(plain);
      expect(text).not.toContain(row?.codeHash);
    }
  });

  it('stores custom options and returns XSS notes as plain text', async () => {
    const { app, cookie } = await setup();
    const expiresAt = new Date(NOW.getTime() + 7 * MS_PER_DAY).toISOString();
    const res = await post(app, '/api/admin/pro-codes', cookie).send({
      durationDays: 3650,
      maxUses: 50,
      expiresAt,
      note: `  ${XSS}  `,
    });
    expect(res.status).toBe(201);
    expect(adminCreatedProCodeSchema.parse(res.body)).toMatchObject({
      durationDays: 3650,
      maxUses: 50,
      expiresAt,
      note: XSS,
    });
    const list = adminProCodeListSchema.parse(
      (await request(app).get('/api/admin/pro-codes').set('Cookie', cookie)).body,
    );
    expect(list.items[0]?.note).toBe(XSS);
  });

  it('rejects bad bodies with 422 and writes nothing', async () => {
    const { app, cookie } = await setup();
    for (const body of [
      { durationDays: 0 },
      { durationDays: 3651 },
      { durationDays: '30' },
      { maxUses: 0 },
      { maxUses: 10_001 },
      { expiresAt: 'tomorrow' },
      { expiresAt: NOW.toISOString() },
      { expiresAt: new Date(NOW.getTime() - 1000).toISOString() },
      { note: 'x'.repeat(501) },
      { code: 'MYOWN-CODE' },
      { usesCount: 5 },
    ]) {
      const res = await post(app, '/api/admin/pro-codes', cookie).send(body);
      expect(res.status, JSON.stringify(body)).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }
    expect(await t.db.select().from(proCodes)).toHaveLength(0);
    expect(await t.db.select().from(auditLog)).toHaveLength(0);
  });

  it('rolls back the code and the audit row when the transaction fails', async () => {
    const admin = await insertUser(t.db, { email: 'a@x.uz', role: 'admin' });
    const service = createProAdminService({
      db: t.db,
      now: () => NOW,
      onBeforeCommit: () => Promise.reject(new Error('boom')),
    });
    await expect(
      service.createCode({ durationDays: 30, maxUses: 1 }, { actorId: admin.id, ip: null }),
    ).rejects.toThrow('boom');
    expect(await t.db.select().from(proCodes)).toHaveLength(0);
    expect(await t.db.select().from(auditLog)).toHaveLength(0);
  });
});

describe('GET /api/admin/pro-codes (postgres)', () => {
  it('derives state on the server, filters by status and pages newest first', async () => {
    const { app, cookie } = await setup();
    const past = new Date(NOW.getTime() - MS_PER_DAY);
    const future = new Date(NOW.getTime() + MS_PER_DAY);
    const seeds = [
      { codeHint: 'ACT1', expiresAt: future },
      { codeHint: 'ACT2' },
      { codeHint: 'USED', maxUses: 2, usesCount: 2 },
      { codeHint: 'EXPD', expiresAt: past },
      { codeHint: 'EXUS', expiresAt: NOW, usesCount: 1 },
      { codeHint: 'REVK', revokedAt: past, expiresAt: past },
    ];
    for (const [i, seed] of seeds.entries()) {
      await insertProCode(t.db, { ...seed, createdAt: new Date(NOW.getTime() - i * 60_000) });
    }

    const all = adminProCodeListSchema.parse(
      (await request(app).get('/api/admin/pro-codes').set('Cookie', cookie)).body,
    );
    expect(all.total).toBe(6);
    expect(all.items.map((c) => [c.codeHint, c.state])).toEqual([
      ['ACT1', 'active'],
      ['ACT2', 'active'],
      ['USED', 'used'],
      ['EXPD', 'expired'],
      ['EXUS', 'expired'],
      ['REVK', 'revoked'],
    ]);
    expect(Object.keys(all.items[0] ?? {})).not.toContain('codeHash');

    const expected = { active: 2, used: 1, expired: 2, revoked: 1 } as const;
    for (const [status, count] of Object.entries(expected)) {
      const res = adminProCodeListSchema.parse(
        (await request(app).get(`/api/admin/pro-codes?status=${status}`).set('Cookie', cookie))
          .body,
      );
      expect(res.total, status).toBe(count);
      expect(res.items.every((c) => c.state === status)).toBe(true);
    }

    const page2 = adminProCodeListSchema.parse(
      (await request(app).get('/api/admin/pro-codes?page=2&size=4').set('Cookie', cookie)).body,
    );
    expect(page2.items.map((c) => c.codeHint)).toEqual(['EXUS', 'REVK']);

    for (const query of ['status=gone', 'size=51', 'page=0']) {
      const res = await request(app).get(`/api/admin/pro-codes?${query}`).set('Cookie', cookie);
      expect(res.status, query).toBe(422);
    }
  });
});

describe('POST /api/admin/pro-codes/:id/revoke (postgres)', () => {
  it('revokes once, audits once, then 409; 404 and 422 for bad ids', async () => {
    const { app, admin, cookie } = await setup();
    const code = await insertProCode(t.db);

    const res = await post(app, `/api/admin/pro-codes/${code.id}/revoke`, cookie);
    expect(res.status).toBe(200);
    expect(adminProCodeSchema.parse(res.body)).toMatchObject({
      id: code.id,
      state: 'revoked',
      revokedAt: NOW.toISOString(),
    });
    const audits = await t.db.select().from(auditLog);
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      actorId: admin.id,
      action: 'pro_code.revoke',
      entityId: code.id,
      before: { revokedAt: null },
      after: { revokedAt: NOW.toISOString() },
    });

    const again = await post(app, `/api/admin/pro-codes/${code.id}/revoke`, cookie);
    expect(again.status).toBe(409);
    expect(errorBody(again).error.code).toBe('CONFLICT');
    expect((await post(app, `/api/admin/pro-codes/${MISSING_ID}/revoke`, cookie)).status).toBe(404);
    expect((await post(app, '/api/admin/pro-codes/nope/revoke', cookie)).status).toBe(422);
    expect(await t.db.select().from(auditLog)).toHaveLength(1);
  });

  it('lets one of many concurrent revokes win', async () => {
    const { app, cookie } = await setup();
    const code = await insertProCode(t.db);
    const results = await Promise.all(
      Array.from({ length: 5 }, () => post(app, `/api/admin/pro-codes/${code.id}/revoke`, cookie)),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409]);
    expect(await t.db.select().from(auditLog)).toHaveLength(1);
  });

  it('makes a revoked code unredeemable', async () => {
    const { app, cookie, userCookie } = await setup();
    const created = adminCreatedProCodeSchema.parse(
      (await post(app, '/api/admin/pro-codes', cookie).send({})).body,
    );
    await post(app, `/api/admin/pro-codes/${created.id}/revoke`, cookie);
    const redeem = await post(app, '/api/pro/redeem', userCookie).send({ code: created.code });
    expect(redeem.status).toBe(422);
    expect(errorBody(redeem).error.code).toBe('PRO_CODE_INVALID');
  });
});
