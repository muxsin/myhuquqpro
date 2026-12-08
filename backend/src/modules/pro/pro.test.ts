import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import type { AuthUser } from '../../core/auth/active-user.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import {
  ACCESS_COOKIE_NAME,
  DEV_JWT_ACCESS_SECRET,
  MS_PER_DAY,
  PRO_BUY_RATE_LIMIT,
  PRO_COIN_DAYS,
  PRO_COIN_PRICE,
  PRO_REDEEM_RATE_LIMIT,
} from '../../core/config/constants.js';
import { users } from '../../core/db/schema/accounts.js';
import { ledger } from '../../core/db/schema/activity.js';
import { proCodes, proEvents } from '../../core/db/schema/pro.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { hashProCode } from './pro-code.js';
import {
  PRO_CODE_INVALID_MESSAGE,
  createProService,
  extendProUntil,
  isActive,
  isProActive,
} from './pro.service.js';

const USER_1_ID = '01950000-0000-7000-8000-000000000001';
const LEGACY_CODES = [
  ['HUQUQ', '2026'].join(''),
  ['PRO', '2026'].join(''),
  ['SERTI', 'FIKAT'].join(''),
];

function makeAuthUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: USER_1_ID,
    email: 'ali@example.uz',
    name: 'Ali',
    role: 'user',
    isOwner: false,
    locale: 'uz',
    proUntil: null,
    coins: 5_000,
    xp: 100,
    attemptsCount: 1,
    bestPercent: 80,
    bestGrade: 'B',
    ...overrides,
  };
}

async function signUserCookie(userId: string = USER_1_ID, role: 'user' | 'admin' = 'user') {
  const token = await signAccessToken(
    { sub: userId, role },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

function makeFakeRootDb(options: {
  activeUsers?: ReadonlyMap<string, AuthUser>;
  txImpl?: (work: (tx: unknown) => Promise<unknown>) => Promise<unknown>;
}): RootDatabase {
  const userMap = options.activeUsers ?? new Map([[USER_1_ID, makeAuthUser()]]);
  const dialect = new PgDialect();

  const select = vi.fn().mockImplementation(() => ({
    from: vi.fn().mockImplementation(() => ({
      where: vi.fn().mockImplementation((condition: unknown) => {
        const { params } = dialect.sqlToQuery(condition as SQL);
        const requestedId = typeof params[0] === 'string' ? params[0] : USER_1_ID;
        return Promise.resolve([userMap.get(requestedId) ?? makeAuthUser({ id: requestedId })]);
      }),
    })),
  }));

  return {
    ...fakeDb(),
    select,
    transaction:
      options.txImpl ??
      vi.fn().mockImplementation(async (work: (tx: unknown) => Promise<unknown>) => {
        const tx = {
          select: vi.fn().mockReturnValue({
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                for: vi.fn().mockResolvedValue([]),
                limit: vi.fn().mockResolvedValue([]),
              }),
            }),
          }),
        };
        return work(tx);
      }),
  } as unknown as RootDatabase;
}

function collectFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      files.push(fullPath);
    }
  }
  return files;
}

describe('pro.service helpers & guards (unit)', () => {
  it('re-exports isProActive and isActive and extends pro_until from max(now, proUntil)', () => {
    const now = new Date('2026-06-01T12:00:00.000Z');
    expect(isActive).toBe(isProActive);
    expect(isActive({ role: 'user', proUntil: new Date(now.getTime() + 1) }, now)).toBe(true);
    expect(isActive({ role: 'user', proUntil: now }, now)).toBe(false);
    expect(isActive({ role: 'admin', proUntil: null }, now)).toBe(true);

    expect(extendProUntil(null, 30, now).getTime()).toBe(now.getTime() + 30 * MS_PER_DAY);
    expect(extendProUntil(now, 30, now).getTime()).toBe(now.getTime() + 30 * MS_PER_DAY);
    expect(extendProUntil(new Date(now.getTime() - 10_000), 30, now).getTime()).toBe(
      now.getTime() + 30 * MS_PER_DAY,
    );
    const activeUntil = new Date(now.getTime() + 10 * MS_PER_DAY);
    expect(extendProUntil(activeUntil, 30, now).getTime()).toBe(
      activeUntil.getTime() + 30 * MS_PER_DAY,
    );
  });

  it('rejects invalid createCode options and empty codes or invalid requestIds before transactions', async () => {
    const transaction = vi.fn();
    const db = { transaction } as unknown as RootDatabase;
    const service = createProService({ db });

    for (const bad of [
      { durationDays: 0 },
      { durationDays: -1 },
      { durationDays: 3651 },
      { durationDays: 1.5 },
      { maxUses: 0 },
      { maxUses: 10001 },
    ]) {
      await expect(service.createCode(bad)).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        status: 422,
      });
    }

    for (const emptyCode of ['', '   ', '---', ' - \t - ']) {
      await expect(service.redeem(USER_1_ID, emptyCode)).rejects.toMatchObject({
        code: 'PRO_CODE_INVALID',
        status: 422,
        message: PRO_CODE_INVALID_MESSAGE,
      });
    }

    await expect(service.buyWithCoins(USER_1_ID, 'not-a-uuid')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 422,
    });

    expect(transaction).not.toHaveBeenCalled();
  });

  it('handles missing user or failed conditional updates cleanly in service unit tests', async () => {
    const txNoUser = {
      select: vi.fn().mockImplementation(() => ({
        from: vi.fn().mockImplementation((table: unknown) => {
          if (table === proCodes) {
            return {
              where: vi.fn().mockReturnValue({
                for: vi.fn().mockResolvedValue([
                  {
                    id: 'code-1',
                    codeHash: hashProCode('ABCD-2345-EF67'),
                    codeHint: 'EF67',
                    durationDays: 30,
                    maxUses: 1,
                    usesCount: 0,
                    expiresAt: null,
                    revokedAt: null,
                  },
                ]),
              }),
            };
          }
          if (table === proEvents) {
            return {
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([]),
              }),
            };
          }
          if (table === users) {
            return {
              where: vi.fn().mockReturnValue({
                for: vi.fn().mockResolvedValue([]),
              }),
            };
          }
          throw new Error('Unexpected table');
        }),
      })),
    };
    const serviceNoUser = createProService({
      db: {
        transaction: vi.fn((work: (tx: unknown) => Promise<unknown>) => work(txNoUser)),
      } as unknown as RootDatabase,
    });

    await expect(serviceNoUser.redeem(USER_1_ID, 'ABCD-2345-EF67')).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      status: 401,
    });
    await expect(serviceNoUser.buyWithCoins(USER_1_ID, randomUUID())).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      status: 401,
    });

    const txFailedUpdates = {
      select: vi.fn().mockImplementation(() => ({
        from: vi.fn().mockImplementation((table: unknown) => {
          if (table === proCodes) {
            return {
              where: vi.fn().mockReturnValue({
                for: vi.fn().mockResolvedValue([
                  {
                    id: 'code-1',
                    codeHash: hashProCode('ABCD-2345-EF67'),
                    codeHint: 'EF67',
                    durationDays: 30,
                    maxUses: 1,
                    usesCount: 0,
                    expiresAt: null,
                    revokedAt: null,
                  },
                ]),
              }),
            };
          }
          if (table === proEvents || table === ledger) {
            return {
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([]),
              }),
            };
          }
          if (table === users) {
            return {
              where: vi.fn().mockReturnValue({
                for: vi
                  .fn()
                  .mockResolvedValue([{ id: USER_1_ID, coins: PRO_COIN_PRICE, proUntil: null }]),
              }),
            };
          }
          throw new Error('Unexpected table');
        }),
      })),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockResolvedValue(undefined),
      }),
    };
    const serviceFailedUpdates = createProService({
      db: {
        transaction: vi.fn((work: (tx: unknown) => Promise<unknown>) => work(txFailedUpdates)),
      } as unknown as RootDatabase,
    });

    await expect(serviceFailedUpdates.redeem(USER_1_ID, 'ABCD-2345-EF67')).rejects.toMatchObject({
      code: 'PRO_CODE_INVALID',
      status: 422,
    });
    await expect(serviceFailedUpdates.buyWithCoins(USER_1_ID, randomUUID())).rejects.toMatchObject({
      code: 'NOT_ENOUGH_COINS',
      status: 409,
    });
  });
});

describe('pro routes auth, validation, redaction, and rate limits (unit)', () => {
  it('requires authentication and sets Cache-Control: no-store on /api/pro/*', async () => {
    const { app } = buildTestApp({ db: { ...fakeDb(), db: makeFakeRootDb({}) } });

    const redeemRes = await request(app).post('/api/pro/redeem').send({ code: 'ABCD-2345-EF67' });
    expect(redeemRes.status).toBe(401);
    expect(redeemRes.headers['cache-control']).toContain('no-store');
    expect(errorBody(redeemRes).error.code).toBe('UNAUTHORIZED');

    const buyRes = await request(app)
      .post('/api/pro/buy-with-coins')
      .send({ requestId: randomUUID() });
    expect(buyRes.status).toBe(401);
    expect(buyRes.headers['cache-control']).toContain('no-store');
    expect(errorBody(buyRes).error.code).toBe('UNAUTHORIZED');
  });

  it('returns 422 VALIDATION_ERROR for malformed payloads and 422 PRO_CODE_INVALID for empty or legacy codes', async () => {
    const { app } = buildTestApp({
      db: { ...fakeDb(), db: makeFakeRootDb({}) },
      env: { TRUST_PROXY: 1 },
    });
    const cookie = await signUserCookie();

    for (const badBody of [{}, { code: 123 }, { code: null }, { code: 'X'.repeat(65) }]) {
      const res = await request(app)
        .post('/api/pro/redeem')
        .set('Cookie', cookie)
        .set('X-Forwarded-For', '192.0.2.1')
        .send(badBody);
      expect(res.status).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }

    for (const badBuyBody of [
      {},
      { requestId: 'not-a-uuid' },
      { requestId: 123 },
      { requestId: null },
    ]) {
      const res = await request(app)
        .post('/api/pro/buy-with-coins')
        .set('Cookie', cookie)
        .send(badBuyBody);
      expect(res.status).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }

    const messages = new Set<string>();
    const invalidCodes = ['', '   ', '---', 'UNKNOWN-CODE-1234', ...LEGACY_CODES];
    for (const [idx, code] of invalidCodes.entries()) {
      const userCookie = await signUserCookie(`01950000-0000-7000-8000-00000000040${idx}`);
      const res = await request(app)
        .post('/api/pro/redeem')
        .set('Cookie', userCookie)
        .set('X-Forwarded-For', `192.0.2.${10 + idx}`)
        .send({ code, coins: 99999, role: 'admin', userId: 'other-user' });
      expect(res.status).toBe(422);
      expect(res.headers['cache-control']).toContain('no-store');
      const body = errorBody(res);
      expect(body.error.code).toBe('PRO_CODE_INVALID');
      expect(body.error.details).toBeUndefined();
      messages.add(body.error.message);
    }
    expect(messages).toEqual(new Set([PRO_CODE_INVALID_MESSAGE]));
  });

  it('redacts submitted PRO code in HTTP request logs and logger payloads', async () => {
    const secretCode = 'SECRET-PRO-CODE-9876';
    const compactSecret = 'SECRETPROCODE9876';
    const { logger, raw: loggerRaw } = captureLogger();

    logger.info({ req: { body: { code: secretCode } } }, 'redeem attempt');
    logger.info({ body: { code: secretCode } }, 'body attempt');
    expect(loggerRaw.join('')).not.toContain(secretCode);
    expect(loggerRaw.join('')).toContain('[redacted]');

    const { app, raw } = buildTestApp({
      db: { ...fakeDb(), db: makeFakeRootDb({}) },
    });
    const cookie = await signUserCookie();

    const failRes = await request(app)
      .post('/api/pro/redeem')
      .set('Cookie', cookie)
      .send({ code: secretCode });
    expect(failRes.status).toBe(422);

    const logOutput = raw.join('');
    expect(logOutput).not.toContain(secretCode);
    expect(logOutput).not.toContain(compactSecret);
    expect(JSON.stringify(failRes.body)).not.toContain(secretCode);

    const crashDb = makeFakeRootDb({
      txImpl: () => Promise.reject(new Error('unexpected failure')),
    });
    const crashApp = buildTestApp({ db: { ...fakeDb(), db: crashDb } });
    const crashRes = await request(crashApp.app)
      .post('/api/pro/redeem')
      .set('Cookie', cookie)
      .send({ code: secretCode });
    expect(crashRes.status).toBe(500);
    expect(crashApp.raw.join('')).not.toContain(secretCode);
    expect(crashApp.raw.join('')).not.toContain(compactSecret);
  });

  it('rate limits POST /api/pro/redeem at 5/15m per user across IPs and 5/15m per IP across users', async () => {
    const redisClient = new FakeRedisClient();
    const { app } = buildTestApp({
      db: { ...fakeDb(), db: makeFakeRootDb({}) },
      redis: fakeRedisHandle(redisClient),
      env: { TRUST_PROXY: 1, RATE_LIMIT_PER_MINUTE: 1000 },
    });

    const user1Cookie = await signUserCookie('01950000-0000-7000-8000-000000000101');
    const user2Cookie = await signUserCookie('01950000-0000-7000-8000-000000000102');

    for (let i = 1; i <= PRO_REDEEM_RATE_LIMIT; i += 1) {
      const res = await request(app)
        .post('/api/pro/redeem')
        .set('Cookie', user1Cookie)
        .set('X-Forwarded-For', `203.0.113.${i}`)
        .send({ code: 'BAD-CODE-1111' });
      expect(res.status).toBe(422);
    }

    const blockedSameUserDifferentIp = await request(app)
      .post('/api/pro/redeem')
      .set('Cookie', user1Cookie)
      .set('X-Forwarded-For', '203.0.113.99')
      .send({ code: 'BAD-CODE-1111' });
    expect(blockedSameUserDifferentIp.status).toBe(429);
    expect(blockedSameUserDifferentIp.headers['cache-control']).toContain('no-store');
    expect(errorBody(blockedSameUserDifferentIp).error.code).toBe('RATE_LIMITED');

    const otherUserFreshIp = await request(app)
      .post('/api/pro/redeem')
      .set('Cookie', user2Cookie)
      .set('X-Forwarded-For', '203.0.113.100')
      .send({ code: 'BAD-CODE-1111' });
    expect(otherUserFreshIp.status).toBe(422);

    const sharedIp = '198.51.100.50';
    for (let i = 1; i <= PRO_REDEEM_RATE_LIMIT; i += 1) {
      const cookie = await signUserCookie(`01950000-0000-7000-8000-00000000020${i}`);
      const res = await request(app)
        .post('/api/pro/redeem')
        .set('Cookie', cookie)
        .set('X-Forwarded-For', sharedIp)
        .send({ code: 'BAD-CODE-1111' });
      expect(res.status).toBe(422);
    }

    const sixthUserSameIp = await request(app)
      .post('/api/pro/redeem')
      .set('Cookie', await signUserCookie('01950000-0000-7000-8000-000000000209'))
      .set('X-Forwarded-For', sharedIp)
      .send({ code: 'BAD-CODE-1111' });
    expect(sixthUserSameIp.status).toBe(429);
    expect(errorBody(sixthUserSameIp).error.code).toBe('RATE_LIMITED');
  });

  it('rate limits POST /api/pro/buy-with-coins at 10/1m per user', async () => {
    const fixedNow = new Date('2026-06-01T12:00:00.000Z');
    const successTx = {
      select: vi.fn().mockImplementation(() => ({
        from: vi.fn().mockImplementation((table: unknown) => {
          if (table === users) {
            return {
              where: vi.fn().mockReturnValue({
                for: vi.fn().mockResolvedValue([{ id: USER_1_ID, coins: 100_000, proUntil: null }]),
              }),
            };
          }
          if (table === ledger) {
            return {
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([]),
              }),
            };
          }
          throw new Error('Unexpected table');
        }),
      })),
      insert: vi.fn().mockImplementation((table: unknown) => ({
        values: vi.fn().mockImplementation(() => {
          if (table === proEvents) {
            return { returning: vi.fn().mockResolvedValue([{ id: 'ev-1' }]) };
          }
          return Promise.resolve();
        }),
      })),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([
              {
                coins: 95_000,
                proUntil: new Date(fixedNow.getTime() + PRO_COIN_DAYS * MS_PER_DAY),
              },
            ]),
          }),
        }),
      }),
    };

    const { app } = buildTestApp({
      db: {
        ...fakeDb(),
        db: makeFakeRootDb({
          txImpl: (work) => work(successTx),
        }),
      },
      env: { TRUST_PROXY: 1, RATE_LIMIT_PER_MINUTE: 1000 },
      now: () => fixedNow,
    });

    const user1Cookie = await signUserCookie(USER_1_ID);
    const user2Cookie = await signUserCookie('01950000-0000-7000-8000-000000000302');

    for (let i = 0; i < PRO_BUY_RATE_LIMIT; i += 1) {
      const res = await request(app)
        .post('/api/pro/buy-with-coins')
        .set('Cookie', user1Cookie)
        .set('X-Forwarded-For', '198.51.100.77')
        .send({ requestId: randomUUID() });
      expect(res.status).toBe(200);
    }

    const blocked = await request(app)
      .post('/api/pro/buy-with-coins')
      .set('Cookie', user1Cookie)
      .set('X-Forwarded-For', '198.51.100.77')
      .send({ requestId: randomUUID() });
    expect(blocked.status).toBe(429);
    expect(errorBody(blocked).error.code).toBe('RATE_LIMITED');

    const user2Res = await request(app)
      .post('/api/pro/buy-with-coins')
      .set('Cookie', user2Cookie)
      .set('X-Forwarded-For', '198.51.100.77')
      .send({ requestId: randomUUID() });
    expect(user2Res.status).toBe(200);
  });

  it('contains none of the legacy PRO codes anywhere in backend/src', () => {
    const srcRoot = join(import.meta.dirname, '..', '..');
    const files = collectFiles(srcRoot);
    expect(files.length).toBeGreaterThan(10);

    for (const filePath of files) {
      const content = readFileSync(filePath, 'utf8');
      for (const legacy of LEGACY_CODES) {
        expect(content, `${filePath} must not contain legacy code`).not.toContain(legacy);
      }
    }
  });
});
