import { randomUUID } from 'node:crypto';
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
  DEV_JWT_ACCESS_SECRET,
  MS_PER_DAY,
  PRO_COIN_DAYS,
  PRO_COIN_PRICE,
} from '../../core/config/constants.js';
import { users } from '../../core/db/schema/accounts.js';
import { ledger } from '../../core/db/schema/activity.js';
import { proCodes, proEvents } from '../../core/db/schema/pro.js';
import { hashProCode } from './pro-code.js';
import { PRO_CODE_INVALID_MESSAGE, createProService, isProActive } from './pro.service.js';

const t = useTestDb();

const LEGACY_CODES = [
  ['HUQUQ', '2026'].join(''),
  ['PRO', '2026'].join(''),
  ['SERTI', 'FIKAT'].join(''),
];

async function makeAccessCookie(userId: string, role: 'user' | 'admin' = 'user'): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

describe('pro module (postgres)', () => {
  it('createCode stores only hash and last-4 hint with defaults and custom metadata', async () => {
    const admin = await insertUser(t.db, { email: 'admin@example.uz', role: 'admin' });
    const service = createProService({ db: t.db });

    const defaultCreated = await service.createCode();
    expect(defaultCreated.durationDays).toBe(30);
    expect(defaultCreated.maxUses).toBe(1);
    expect(defaultCreated.expiresAt).toBeNull();
    expect(defaultCreated.note).toBeNull();
    expect(defaultCreated.createdBy).toBeNull();
    expect(defaultCreated.codeHint).toBe(defaultCreated.code.slice(-4));

    const expiresAt = new Date('2027-01-01T00:00:00.000Z');
    const customCreated = await service.createCode({
      durationDays: 14,
      maxUses: 5,
      expiresAt,
      note: '  VIP batch  ',
      createdBy: admin.id,
    });

    const [persisted] = await t.db.select().from(proCodes).where(eq(proCodes.id, customCreated.id));
    expect(persisted).toBeDefined();
    expect(persisted?.codeHash).toBe(hashProCode(customCreated.code));
    expect(persisted?.codeHash).not.toBe(customCreated.code);
    expect(persisted?.codeHint).toBe(customCreated.code.replace(/-/g, '').slice(-4));
    expect(persisted?.usesCount).toBe(0);
    expect(persisted?.durationDays).toBe(14);
    expect(persisted?.maxUses).toBe(5);
    expect(persisted?.expiresAt?.toISOString()).toBe(expiresAt.toISOString());
    expect(persisted?.note).toBe('VIP batch');
    expect(persisted?.createdBy).toBe(admin.id);
    expect(JSON.stringify(persisted)).not.toContain(customCreated.code);
  });

  it('redeems a 30-day code for free, expired, and active PRO users and normalizes input', async () => {
    let currentNow = new Date('2026-06-01T12:00:00.000Z');
    const service = createProService({ db: t.db, now: () => currentNow });
    const { app } = buildTestApp({ db: t.handle, now: () => currentNow });

    const freeUser = await insertUser(t.db, { email: 'free@example.uz', proUntil: null });
    const code1 = await service.createCode({ durationDays: 30, maxUses: 1 });
    const freeCookie = await makeAccessCookie(freeUser.id);

    const normalizedInput = `  ${code1.code.toLowerCase().replace(/-/g, '  ')} `;
    const res1 = await request(app)
      .post('/api/pro/redeem')
      .set('Cookie', freeCookie)
      .send({ code: normalizedInput });

    expect(res1.status).toBe(200);
    expect(res1.headers['cache-control']).toContain('no-store');
    const expectedFreeUntil = new Date(currentNow.getTime() + 30 * MS_PER_DAY);
    expect(res1.body).toEqual({ proUntil: expectedFreeUntil.toISOString(), days: 30 });

    const [updatedFree] = await t.db.select().from(users).where(eq(users.id, freeUser.id));
    expect(updatedFree?.proUntil?.getTime()).toBe(expectedFreeUntil.getTime());
    expect(isProActive({ role: 'user', proUntil: updatedFree!.proUntil }, currentNow)).toBe(true);

    const [code1Row] = await t.db.select().from(proCodes).where(eq(proCodes.id, code1.id));
    expect(code1Row?.usesCount).toBe(1);

    const events1 = await t.db.select().from(proEvents).where(eq(proEvents.userId, freeUser.id));
    expect(events1).toHaveLength(1);
    expect(events1[0]).toMatchObject({
      userId: freeUser.id,
      source: 'code',
      codeId: code1.id,
      days: 30,
      proUntilAfter: expectedFreeUntil,
    });

    const code2 = await service.createCode({ durationDays: 15, maxUses: 1 });
    const res2 = await request(app)
      .post('/api/pro/redeem')
      .set('Cookie', freeCookie)
      .send({ code: code2.code });
    expect(res2.status).toBe(200);
    const expectedExtended = new Date(expectedFreeUntil.getTime() + 15 * MS_PER_DAY);
    expect(res2.body).toEqual({ proUntil: expectedExtended.toISOString(), days: 15 });

    const expiredUser = await insertUser(t.db, {
      email: 'expired@example.uz',
      proUntil: new Date(currentNow.getTime()),
    });
    const code3 = await service.createCode({ durationDays: 30, maxUses: 1 });
    const res3 = await service.redeem(expiredUser.id, code3.code);
    expect(res3.proUntil).toBe(new Date(currentNow.getTime() + 30 * MS_PER_DAY).toISOString());

    currentNow = new Date(currentNow.getTime() + 5_000);
    const pastUser = await insertUser(t.db, {
      email: 'past@example.uz',
      proUntil: new Date(currentNow.getTime() - 10_000),
    });
    const code4 = await service.createCode({ durationDays: 30, maxUses: 1 });
    const res4 = await service.redeem(pastUser.id, code4.code);
    expect(res4.proUntil).toBe(new Date(currentNow.getTime() + 30 * MS_PER_DAY).toISOString());
  });

  it('returns 409 PRO_CODE_ALREADY_USED before usesCount >= maxUses and 422 PRO_CODE_INVALID for all invalid states', async () => {
    const currentNow = new Date('2026-06-01T12:00:00.000Z');
    const service = createProService({ db: t.db, now: () => currentNow });
    const { app } = buildTestApp({
      db: t.handle,
      now: () => currentNow,
      env: { TRUST_PROXY: 1 },
    });

    const userA = await insertUser(t.db, { email: 'a@example.uz' });
    const userB = await insertUser(t.db, { email: 'b@example.uz' });
    const userC = await insertUser(t.db, { email: 'c@example.uz' });
    const userD = await insertUser(t.db, { email: 'd@example.uz' });
    const cookieA = await makeAccessCookie(userA.id);
    const cookieB = await makeAccessCookie(userB.id);
    const cookieC = await makeAccessCookie(userC.id);
    const cookieD = await makeAccessCookie(userD.id);

    const singleCode = await service.createCode({ durationDays: 30, maxUses: 1 });
    expect(
      (
        await request(app)
          .post('/api/pro/redeem')
          .set('Cookie', cookieA)
          .set('X-Forwarded-For', '203.0.113.1')
          .send({ code: singleCode.code })
      ).status,
    ).toBe(200);

    const retryA = await request(app)
      .post('/api/pro/redeem')
      .set('Cookie', cookieA)
      .set('X-Forwarded-For', '203.0.113.1')
      .send({ code: singleCode.code.toLowerCase().replace(/-/g, '') });
    expect(retryA.status).toBe(409);
    expect(errorBody(retryA).error.code).toBe('PRO_CODE_ALREADY_USED');

    const usedUpB = await request(app)
      .post('/api/pro/redeem')
      .set('Cookie', cookieB)
      .set('X-Forwarded-For', '203.0.113.2')
      .send({ code: singleCode.code });
    expect(usedUpB.status).toBe(422);
    expect(errorBody(usedUpB).error).toEqual({
      code: 'PRO_CODE_INVALID',
      message: PRO_CODE_INVALID_MESSAGE,
    });

    const multiCode = await service.createCode({ durationDays: 30, maxUses: 2 });
    await service.redeem(userA.id, multiCode.code);
    await expect(service.redeem(userA.id, multiCode.code)).rejects.toMatchObject({
      code: 'PRO_CODE_ALREADY_USED',
      status: 409,
    });
    await service.redeem(userB.id, multiCode.code);
    await expect(service.redeem(userC.id, multiCode.code)).rejects.toMatchObject({
      code: 'PRO_CODE_INVALID',
      status: 422,
      message: PRO_CODE_INVALID_MESSAGE,
    });

    const revoked = await service.createCode();
    await t.db
      .update(proCodes)
      .set({ revokedAt: new Date('2026-06-01T11:00:00.000Z') })
      .where(eq(proCodes.id, revoked.id));

    const expiredExact = await service.createCode({ expiresAt: currentNow });
    const expiredPast = await service.createCode({
      expiresAt: new Date(currentNow.getTime() - 1),
    });

    const invalidCases = [
      '',
      '   ',
      '---',
      'ZZZZ-9999-XXXX',
      revoked.code,
      expiredExact.code,
      expiredPast.code,
      ...LEGACY_CODES,
    ];
    for (const [idx, badCode] of invalidCases.entries()) {
      const useSecondUser = idx >= 5;
      const res = await request(app)
        .post('/api/pro/redeem')
        .set('Cookie', useSecondUser ? cookieD : cookieC)
        .set('X-Forwarded-For', useSecondUser ? '203.0.113.4' : '203.0.113.3')
        .send({ code: badCode });
      expect(res.status).toBe(422);
      expect(errorBody(res).error).toEqual({
        code: 'PRO_CODE_INVALID',
        message: PRO_CODE_INVALID_MESSAGE,
      });
    }

    const almostExpired = await service.createCode({
      expiresAt: new Date(currentNow.getTime() + 1),
    });
    const boundaryOk = await service.redeem(userC.id, almostExpired.code);
    expect(boundaryOk.days).toBe(30);
  });

  it('serializes parallel code redemptions safely under Postgres concurrency', async () => {
    const currentNow = new Date('2026-06-01T12:00:00.000Z');
    const service = createProService({ db: t.db, now: () => currentNow });

    const oneUse = await service.createCode({ maxUses: 1 });
    const racers1 = await Promise.all(
      Array.from({ length: 5 }, (_, i) => insertUser(t.db, { email: `r1_${i}@example.uz` })),
    );
    const settled1 = await Promise.allSettled(
      racers1.map((u) => service.redeem(u.id, oneUse.code)),
    );
    expect(settled1.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected1 = settled1.filter((r) => r.status === 'rejected');
    expect(rejected1).toHaveLength(4);
    for (const r of rejected1) {
      expect(r.reason).toMatchObject({ code: 'PRO_CODE_INVALID', status: 422 });
    }
    const [oneUseRow] = await t.db.select().from(proCodes).where(eq(proCodes.id, oneUse.id));
    expect(oneUseRow?.usesCount).toBe(1);

    const twoUse = await service.createCode({ maxUses: 2 });
    const racers2 = await Promise.all(
      Array.from({ length: 5 }, (_, i) => insertUser(t.db, { email: `r2_${i}@example.uz` })),
    );
    const settled2 = await Promise.allSettled(
      racers2.map((u) => service.redeem(u.id, twoUse.code)),
    );
    expect(settled2.filter((r) => r.status === 'fulfilled')).toHaveLength(2);
    expect(settled2.filter((r) => r.status === 'rejected')).toHaveLength(3);
    const [twoUseRow] = await t.db.select().from(proCodes).where(eq(proCodes.id, twoUse.id));
    expect(twoUseRow?.usesCount).toBe(2);

    const multiUse = await service.createCode({ maxUses: 5 });
    const sameUser = await insertUser(t.db, { email: 'same_racer@example.uz' });
    const sameUserSettled = await Promise.allSettled(
      Array.from({ length: 5 }, () => service.redeem(sameUser.id, multiUse.code)),
    );
    expect(sameUserSettled.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const sameUserRejected = sameUserSettled.filter((r) => r.status === 'rejected');
    expect(sameUserRejected).toHaveLength(4);
    for (const r of sameUserRejected) {
      expect(r.reason).toMatchObject({ code: 'PRO_CODE_ALREADY_USED', status: 409 });
    }
    const [multiRow] = await t.db.select().from(proCodes).where(eq(proCodes.id, multiUse.id));
    expect(multiRow?.usesCount).toBe(1);
  });

  it('buys PRO with 5000 coins, rejects 4999 coins, preserves XP, and handles replay & concurrency', async () => {
    const currentNow = new Date('2026-06-01T12:00:00.000Z');
    const { app } = buildTestApp({ db: t.handle, now: () => currentNow });

    const poorUser = await insertUser(t.db, {
      email: 'poor@example.uz',
      coins: PRO_COIN_PRICE - 1,
      xp: 333,
    });
    const poorCookie = await makeAccessCookie(poorUser.id);
    const poorReqId = randomUUID();

    const poorRes = await request(app)
      .post('/api/pro/buy-with-coins')
      .set('Cookie', poorCookie)
      .send({ requestId: poorReqId });
    expect(poorRes.status).toBe(409);
    expect(poorRes.headers['cache-control']).toContain('no-store');
    expect(errorBody(poorRes).error.code).toBe('NOT_ENOUGH_COINS');

    const [poorAfter] = await t.db.select().from(users).where(eq(users.id, poorUser.id));
    expect(poorAfter?.coins).toBe(4_999);
    expect(poorAfter?.xp).toBe(333);
    expect(poorAfter?.proUntil).toBeNull();
    expect(await t.db.select().from(ledger).where(eq(ledger.userId, poorUser.id))).toHaveLength(0);

    const exactUser = await insertUser(t.db, {
      email: 'exact@example.uz',
      coins: PRO_COIN_PRICE,
      xp: 777,
      proUntil: null,
    });
    const exactCookie = await makeAccessCookie(exactUser.id);
    const reqId1 = randomUUID();

    const buyRes = await request(app)
      .post('/api/pro/buy-with-coins')
      .set('Cookie', exactCookie)
      .send({ requestId: reqId1 });
    expect(buyRes.status).toBe(200);
    expect(buyRes.headers['cache-control']).toContain('no-store');
    const expectedProUntil = new Date(currentNow.getTime() + PRO_COIN_DAYS * MS_PER_DAY);
    expect(buyRes.body).toEqual({
      proUntil: expectedProUntil.toISOString(),
      coins: 0,
      days: PRO_COIN_DAYS,
    });

    const [exactAfter] = await t.db.select().from(users).where(eq(users.id, exactUser.id));
    expect(exactAfter?.coins).toBe(0);
    expect(exactAfter?.xp).toBe(777);
    expect(exactAfter?.proUntil?.getTime()).toBe(expectedProUntil.getTime());

    const exactLedger = await t.db.select().from(ledger).where(eq(ledger.userId, exactUser.id));
    expect(exactLedger).toHaveLength(1);
    expect(exactLedger[0]).toMatchObject({
      userId: exactUser.id,
      coinsDelta: -5_000,
      xpDelta: 0,
      reason: 'pro_purchase',
      refId: reqId1,
    });

    const exactEvents = await t.db
      .select()
      .from(proEvents)
      .where(eq(proEvents.userId, exactUser.id));
    expect(exactEvents).toHaveLength(1);
    expect(exactEvents[0]).toMatchObject({
      userId: exactUser.id,
      source: 'coins',
      codeId: null,
      days: PRO_COIN_DAYS,
      proUntilAfter: expectedProUntil,
    });

    const replayRes = await request(app)
      .post('/api/pro/buy-with-coins')
      .set('Cookie', exactCookie)
      .send({ requestId: reqId1 });
    expect(replayRes.status).toBe(200);
    expect(replayRes.body).toEqual({
      proUntil: expectedProUntil.toISOString(),
      coins: 0,
      days: PRO_COIN_DAYS,
    });
    expect(await t.db.select().from(ledger).where(eq(ledger.userId, exactUser.id))).toHaveLength(1);
    expect(
      await t.db.select().from(proEvents).where(eq(proEvents.userId, exactUser.id)),
    ).toHaveLength(1);

    const parallelUser = await insertUser(t.db, {
      email: 'parallel@example.uz',
      coins: PRO_COIN_PRICE,
      xp: 50,
    });
    const parallelCookie = await makeAccessCookie(parallelUser.id);
    const [p1, p2] = await Promise.all([
      request(app)
        .post('/api/pro/buy-with-coins')
        .set('Cookie', parallelCookie)
        .send({ requestId: randomUUID() }),
      request(app)
        .post('/api/pro/buy-with-coins')
        .set('Cookie', parallelCookie)
        .send({ requestId: randomUUID() }),
    ]);
    const statuses = [p1.status, p2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const [parallelAfter] = await t.db.select().from(users).where(eq(users.id, parallelUser.id));
    expect(parallelAfter?.coins).toBe(0);
    expect(parallelAfter?.xp).toBe(50);
    expect(await t.db.select().from(ledger).where(eq(ledger.userId, parallelUser.id))).toHaveLength(
      1,
    );
    expect(
      await t.db.select().from(proEvents).where(eq(proEvents.userId, parallelUser.id)),
    ).toHaveLength(1);

    const richUser = await insertUser(t.db, {
      email: 'rich@example.uz',
      coins: PRO_COIN_PRICE * 2,
      proUntil: new Date(currentNow.getTime() + 10 * MS_PER_DAY),
    });
    const sameReqId = randomUUID();
    const service = createProService({ db: t.db, now: () => currentNow });
    const [same1, same2] = await Promise.all([
      service.buyWithCoins(richUser.id, sameReqId),
      service.buyWithCoins(richUser.id, sameReqId),
    ]);
    const expectedRichUntil = new Date(currentNow.getTime() + 40 * MS_PER_DAY);
    expect(same1).toEqual({ proUntil: expectedRichUntil.toISOString(), coins: 5_000, days: 30 });
    expect(same2).toEqual({ proUntil: expectedRichUntil.toISOString(), coins: 5_000, days: 30 });
    expect(await t.db.select().from(ledger).where(eq(ledger.userId, richUser.id))).toHaveLength(1);
    expect(
      await t.db.select().from(proEvents).where(eq(proEvents.userId, richUser.id)),
    ).toHaveLength(1);

    const secondPurchase = await service.buyWithCoins(richUser.id, randomUUID());
    const expectedRichTwiceUntil = new Date(currentNow.getTime() + 70 * MS_PER_DAY);
    expect(secondPurchase).toEqual({
      proUntil: expectedRichTwiceUntil.toISOString(),
      coins: 0,
      days: 30,
    });
    expect(await t.db.select().from(ledger).where(eq(ledger.userId, richUser.id))).toHaveLength(2);
    expect(
      await t.db.select().from(proEvents).where(eq(proEvents.userId, richUser.id)),
    ).toHaveLength(2);
  });

  it('rolls back all changes on transaction failure for both redeem and buyWithCoins', async () => {
    const currentNow = new Date('2026-06-01T12:00:00.000Z');
    const failingService = createProService({
      db: t.db,
      now: () => currentNow,
      onBeforeCommit: () => Promise.reject(new Error('forced rollback')),
    });

    const user = await insertUser(t.db, {
      email: 'rollback@example.uz',
      coins: PRO_COIN_PRICE,
      xp: 120,
      proUntil: null,
    });
    const code = await failingService.createCode({ durationDays: 30, maxUses: 1 });

    await expect(failingService.redeem(user.id, code.code)).rejects.toThrow('forced rollback');

    const [afterRedeemFailUser] = await t.db.select().from(users).where(eq(users.id, user.id));
    const [afterRedeemFailCode] = await t.db
      .select()
      .from(proCodes)
      .where(eq(proCodes.id, code.id));
    expect(afterRedeemFailUser?.proUntil).toBeNull();
    expect(afterRedeemFailCode?.usesCount).toBe(0);
    expect(await t.db.select().from(proEvents).where(eq(proEvents.userId, user.id))).toHaveLength(
      0,
    );

    await expect(failingService.buyWithCoins(user.id, randomUUID())).rejects.toThrow(
      'forced rollback',
    );

    const [afterBuyFailUser] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(afterBuyFailUser?.coins).toBe(PRO_COIN_PRICE);
    expect(afterBuyFailUser?.xp).toBe(120);
    expect(afterBuyFailUser?.proUntil).toBeNull();
    expect(await t.db.select().from(ledger).where(eq(ledger.userId, user.id))).toHaveLength(0);
    expect(await t.db.select().from(proEvents).where(eq(proEvents.userId, user.id))).toHaveLength(
      0,
    );

    const normalService = createProService({ db: t.db, now: () => currentNow });
    const rawInserted = await insertProCode(t.db, { codeHash: hashProCode('TEST-CODE-1234') });
    await expect(normalService.redeem(randomUUID(), 'TEST-CODE-1234')).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      status: 401,
    });
    const [untouchedCode] = await t.db
      .select()
      .from(proCodes)
      .where(eq(proCodes.id, rawInserted.id));
    expect(untouchedCode?.usesCount).toBe(0);
  });
});
