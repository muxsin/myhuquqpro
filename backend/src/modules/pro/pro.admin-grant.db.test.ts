import { eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { insertUser } from '../../../tests/helpers/db-fixtures.js';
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
import { users } from '../../core/db/schema/accounts.js';
import { auditLog } from '../../core/db/schema/audit.js';
import { proEvents } from '../../core/db/schema/pro.js';
import {
  createProAdminGrantService,
  reduceProUntil,
  revokedWholeDays,
} from './pro.admin-grant.service.js';
import { adminSetUserProResponseSchema } from './pro.admin.schema.js';

const t = useTestDb();

const NOW = new Date('2026-06-01T12:00:00.000Z');
const MISSING_ID = '019a0000-0000-7000-8000-0000000000ff';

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
  const user = await insertUser(t.db, { name: 'Ali', email: 'ali@x.uz' });
  const { app } = buildTestApp({ db: t.handle, now: () => NOW });
  return { app, admin, user, cookie: await cookieFor(admin.id, 'admin') };
}

function post(app: Parameters<typeof request>[0], path: string, cookie: string) {
  return request(app).post(path).set('Cookie', cookie).set('Origin', DEFAULT_APP_URL);
}

describe('reduceProUntil', () => {
  it('subtracts days and never goes below now', () => {
    const in30 = new Date(NOW.getTime() + 30 * MS_PER_DAY);
    expect(reduceProUntil(in30, 10, NOW).getTime()).toBe(NOW.getTime() + 20 * MS_PER_DAY);
    expect(reduceProUntil(in30, 30, NOW).getTime()).toBe(NOW.getTime());
    expect(reduceProUntil(in30, 400, NOW).getTime()).toBe(NOW.getTime());
  });

  it('counts the removed time in whole days, rounding a partial day up', () => {
    const in30 = new Date(NOW.getTime() + 30 * MS_PER_DAY);
    const in29Half = new Date(NOW.getTime() + 29.5 * MS_PER_DAY);
    expect(revokedWholeDays(in30, reduceProUntil(in30, 400, NOW))).toBe(30);
    expect(revokedWholeDays(in30, reduceProUntil(in30, 30, NOW))).toBe(30);
    expect(revokedWholeDays(in30, reduceProUntil(in30, 29, NOW))).toBe(29);
    expect(revokedWholeDays(in29Half, reduceProUntil(in29Half, 400, NOW))).toBe(30);
    expect(revokedWholeDays(in29Half, reduceProUntil(in29Half, 29, NOW))).toBe(29);
    expect(revokedWholeDays(new Date(NOW.getTime() + 1), NOW)).toBe(1);
  });
});

describe('POST /api/admin/users/:id/pro (postgres)', () => {
  it('grants 30 days to an expired user from now and extends an active one', async () => {
    const { app, admin, cookie } = await setup();
    const expired = await insertUser(t.db, {
      email: 'exp@x.uz',
      proUntil: new Date(NOW.getTime() - 5 * MS_PER_DAY),
    });
    const active = await insertUser(t.db, {
      email: 'act@x.uz',
      proUntil: new Date(NOW.getTime() + 10 * MS_PER_DAY),
    });

    const res = await post(app, `/api/admin/users/${expired.id}/pro`, cookie).send({
      action: 'grant',
      days: 30,
    });
    expect(res.status).toBe(200);
    const expected = new Date(NOW.getTime() + 30 * MS_PER_DAY);
    expect(adminSetUserProResponseSchema.parse(res.body)).toEqual({
      userId: expired.id,
      proUntil: expected.toISOString(),
      days: 30,
    });

    const [row] = await t.db.select().from(users).where(eq(users.id, expired.id));
    expect(row?.proUntil?.toISOString()).toBe(expected.toISOString());

    const extended = await post(app, `/api/admin/users/${active.id}/pro`, cookie).send({
      action: 'grant',
      days: 30,
    });
    expect(adminSetUserProResponseSchema.parse(extended.body).proUntil).toBe(
      new Date(NOW.getTime() + 40 * MS_PER_DAY).toISOString(),
    );

    const events = await t.db.select().from(proEvents).where(eq(proEvents.userId, expired.id));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      source: 'admin',
      codeId: null,
      days: 30,
      createdBy: admin.id,
    });
    expect(events[0]?.proUntilAfter.toISOString()).toBe(expected.toISOString());

    const audits = await t.db.select().from(auditLog);
    expect(audits).toHaveLength(2);
    expect(audits.every((a) => a.action === 'user.pro_grant' && a.actorId === admin.id)).toBe(true);
  });

  it('revokes 400 days from 30 left down to now, and partial revokes subtract', async () => {
    const { app, cookie } = await setup();
    const target = await insertUser(t.db, {
      email: 'r@x.uz',
      proUntil: new Date(NOW.getTime() + 30 * MS_PER_DAY),
    });
    const partial = await insertUser(t.db, {
      email: 'p@x.uz',
      proUntil: new Date(NOW.getTime() + 30 * MS_PER_DAY),
    });

    const res = await post(app, `/api/admin/users/${target.id}/pro`, cookie).send({
      action: 'revoke',
      days: 400,
    });
    expect(res.status).toBe(200);
    expect(adminSetUserProResponseSchema.parse(res.body)).toEqual({
      userId: target.id,
      proUntil: NOW.toISOString(),
      days: -30,
    });
    const [event] = await t.db.select().from(proEvents).where(eq(proEvents.userId, target.id));
    expect(event).toMatchObject({ source: 'admin', days: -30 });
    expect(event?.proUntilAfter.toISOString()).toBe(NOW.toISOString());
    const [revokeAudit] = await t.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityId, target.id));
    expect(revokeAudit?.after).toMatchObject({ days: -30 });

    const part = await post(app, `/api/admin/users/${partial.id}/pro`, cookie).send({
      action: 'revoke',
      days: 10,
    });
    expect(adminSetUserProResponseSchema.parse(part.body)).toMatchObject({
      proUntil: new Date(NOW.getTime() + 20 * MS_PER_DAY).toISOString(),
      days: -10,
    });
    const [partEvent] = await t.db.select().from(proEvents).where(eq(proEvents.userId, partial.id));
    expect(partEvent?.days).toBe(-10);

    const none = await post(app, `/api/admin/users/${target.id}/pro`, cookie).send({
      action: 'revoke',
      days: 1,
    });
    expect(none.status).toBe(409);
    expect(errorBody(none).error.code).toBe('CONFLICT');
    expect(await auditCount()).toBe(2);
  });

  it('accepts 1 and 3650 days and rejects bad bodies with 422', async () => {
    const { app, user, cookie } = await setup();
    const path = `/api/admin/users/${user.id}/pro`;
    for (const body of [
      { action: 'grant', days: 0 },
      { action: 'grant', days: 3651 },
      { action: 'grant', days: -5 },
      { action: 'grant', days: 1.5 },
      { action: 'grant', days: '30' },
      { action: 'extend', days: 30 },
      { action: 'grant' },
      { action: 'grant', days: 30, proUntil: '2099-01-01T00:00:00Z' },
      {},
    ]) {
      const res = await post(app, path, cookie).send(body);
      expect(res.status, JSON.stringify(body)).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }
    expect(await auditCount()).toBe(0);

    expect((await post(app, path, cookie).send({ action: 'grant', days: 1 })).status).toBe(200);
    const max = await post(app, path, cookie).send({ action: 'grant', days: 3650 });
    expect(adminSetUserProResponseSchema.parse(max.body).proUntil).toBe(
      new Date(NOW.getTime() + 3651 * MS_PER_DAY).toISOString(),
    );
    expect(await auditCount()).toBe(2);
  });

  it('answers 404 for missing or deleted users, 409 for blocked users, 422 for bad ids', async () => {
    const { app, cookie } = await setup();
    const deleted = await insertUser(t.db, { email: 'd@x.uz', deletedAt: NOW });
    const blocked = await insertUser(t.db, { email: 'bl@x.uz', blockedAt: NOW });
    const grant = { action: 'grant', days: 30 };

    for (const [id, status] of [
      [MISSING_ID, 404],
      [deleted.id, 404],
      [blocked.id, 409],
      ['not-a-uuid', 422],
    ] as const) {
      const res = await post(app, `/api/admin/users/${id}/pro`, cookie).send(grant);
      expect(res.status, id).toBe(status);
    }
    expect(await t.db.select().from(proEvents)).toHaveLength(0);
    expect(await auditCount()).toBe(0);
  });

  it('lets an admin revoke PRO from a blocked user but not grant it', async () => {
    const { app, cookie } = await setup();
    const proUntil = new Date(NOW.getTime() + 30 * MS_PER_DAY);
    const blocked = await insertUser(t.db, { email: 'bl@x.uz', blockedAt: NOW, proUntil });
    const path = `/api/admin/users/${blocked.id}/pro`;

    const grant = await post(app, path, cookie).send({ action: 'grant', days: 10 });
    expect(grant.status).toBe(409);

    const revoke = await post(app, path, cookie).send({ action: 'revoke', days: 30 });
    expect(revoke.status).toBe(200);
    expect(adminSetUserProResponseSchema.parse(revoke.body)).toEqual({
      userId: blocked.id,
      proUntil: NOW.toISOString(),
      days: -30,
    });
    const [row] = await t.db.select().from(users).where(eq(users.id, blocked.id));
    expect(row?.proUntil?.toISOString()).toBe(NOW.toISOString());
    expect(row?.blockedAt?.toISOString()).toBe(NOW.toISOString());
    const events = await t.db.select().from(proEvents).where(eq(proEvents.userId, blocked.id));
    expect(events).toHaveLength(1);
    expect(events[0]?.days).toBe(-30);
    expect(await auditCount()).toBe(1);
  });

  it('serialises concurrent grants so every grant counts once', async () => {
    const { app, user, cookie } = await setup();
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        post(app, `/api/admin/users/${user.id}/pro`, cookie).send({ action: 'grant', days: 10 }),
      ),
    );
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    const [row] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(row?.proUntil?.toISOString()).toBe(
      new Date(NOW.getTime() + 50 * MS_PER_DAY).toISOString(),
    );
    expect(await t.db.select().from(proEvents)).toHaveLength(5);
    expect(await auditCount()).toBe(5);
  });

  it('rolls back pro_until, the pro event and the audit row when the transaction fails', async () => {
    const admin = await insertUser(t.db, { email: 'a@x.uz', role: 'admin' });
    const user = await insertUser(t.db, { email: 'u@x.uz' });
    const service = createProAdminGrantService({
      db: t.db,
      now: () => NOW,
      onBeforeCommit: () => Promise.reject(new Error('boom')),
    });

    await expect(
      service.setUserPro(user.id, { action: 'grant', days: 30 }, { actorId: admin.id, ip: null }),
    ).rejects.toThrow('boom');

    const [row] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(row?.proUntil).toBeNull();
    expect(await t.db.select().from(proEvents)).toHaveLength(0);
    expect(await auditCount()).toBe(0);
  });
});
