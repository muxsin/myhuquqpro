import { eq } from 'drizzle-orm';
import type { TokenPayload } from 'google-auth-library';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { insertUser } from '../../../tests/helpers/db-fixtures.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { createGoogleVerifier } from '../../core/auth/google.js';
import type { GoogleIdTokenClient } from '../../core/auth/google.js';
import { hashPassword, verifyPassword } from '../../core/auth/password.js';
import { hashToken } from '../../core/auth/tokens.js';
import {
  ACCESS_COOKIE_NAME,
  LOGIN_FAILURE_LIMIT,
  PASSWORD_RESET_EMAIL_LIMIT,
  PASSWORD_RESET_TTL_MINUTES,
  REFRESH_COOKIE_NAME,
} from '../../core/config/constants.js';
import { passwordResets, users } from '../../core/db/schema/accounts.js';
import { auditLog } from '../../core/db/schema/audit.js';
import { createMailer, createMemoryMailTransport } from '../../core/mail/mailer.js';
import { sessionUserSchema } from './auth.schema.js';

const t = useTestDb();
const GOOGLE_CLIENT_ID = 'google-client-123.apps.googleusercontent.com';

function extractCookie(res: request.Response, name: string): string | undefined {
  const header = res.headers['set-cookie'] as unknown as string[] | undefined;
  if (!header) return undefined;
  const prefix = `${name}=`;
  const match = header.find((c) => c.startsWith(prefix));
  if (!match) return undefined;
  const value = match.slice(prefix.length).split(';')[0] ?? '';
  return value.length > 0 ? value : undefined;
}

function cookiePair(res: request.Response): string {
  const access = extractCookie(res, ACCESS_COOKIE_NAME);
  const refresh = extractCookie(res, REFRESH_COOKIE_NAME);
  return [
    access ? `${ACCESS_COOKIE_NAME}=${access}` : '',
    refresh ? `${REFRESH_COOKIE_NAME}=${refresh}` : '',
  ]
    .filter(Boolean)
    .join('; ');
}

function extractResetToken(text: string): string {
  const match = /token=([A-Za-z0-9_-]+)/.exec(text);
  expect(match?.[1]).toBeTruthy();
  return match![1]!;
}

function createAuthApp(
  options: {
    clock?: () => Date;
    googlePayload?: TokenPayload;
    googleClientId?: string | undefined;
    redis?: FakeRedisClient;
  } = {},
) {
  const transport = createMemoryMailTransport();
  const mailer = createMailer({
    env: {
      NODE_ENV: 'test',
      SMTP_HOST: undefined,
      SMTP_PORT: 587,
      SMTP_USER: undefined,
      SMTP_PASSWORD: undefined,
      MAIL_FROM: 'MyHuquqPro <no-reply@myhuquqpro.uz>',
    },
    logger: captureLogger('warn').logger,
    transport,
  });

  const googleClient: GoogleIdTokenClient = {
    verifyIdToken: vi.fn().mockImplementation(() =>
      Promise.resolve({
        getPayload: () => options.googlePayload,
      }),
    ),
  };

  const clientId = options.googleClientId ?? GOOGLE_CLIENT_ID;
  const googleVerifier = createGoogleVerifier(
    options.googlePayload
      ? { clientId, client: googleClient }
      : { clientId: options.googleClientId },
  );

  const testApp = buildTestApp({
    db: t.handle,
    redis: options.redis ? fakeRedisHandle(options.redis, true) : null,
    mailer,
    googleVerifier,
    env: {
      APP_URL: 'https://myhuquqpro.uz',
      GOOGLE_CLIENT_ID: options.googleClientId,
    },
    ...(options.clock ? { now: options.clock } : {}),
  });

  return { ...testApp, transport };
}

describe('POST /api/auth/register (postgres)', () => {
  it('creates an active user with argon2id password, cookies, audit log, and safe DTO', async () => {
    const { app, raw } = createAuthApp();
    const res = await request(app).post('/api/auth/register').send({
      name: '  <img onerror=alert(1)> Ali  ',
      email: 'Ali@Example.uz',
      password: 'strong-password-1',
      locale: 'ru',
      role: 'admin',
      coins: 9999,
      isOwner: true,
    });

    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    const user = sessionUserSchema.parse(res.body);
    expect(user).toMatchObject({
      email: 'ali@example.uz',
      name: '<img onerror=alert(1)> Ali',
      role: 'user',
      isOwner: false,
      locale: 'ru',
      coins: 0,
      xp: 0,
    });
    expect(res.body).not.toHaveProperty('passwordHash');
    expect(res.body).not.toHaveProperty('accessToken');
    expect(res.body).not.toHaveProperty('refreshToken');

    const access = extractCookie(res, ACCESS_COOKIE_NAME);
    const refresh = extractCookie(res, REFRESH_COOKIE_NAME);
    expect(access).toBeDefined();
    expect(refresh).toBeDefined();
    expect(raw.join('')).not.toContain('strong-password-1');
    expect(raw.join('')).not.toContain(access!);
    expect(raw.join('')).not.toContain(refresh!);

    const [dbUser] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(dbUser!.passwordHash?.startsWith('$argon2id$')).toBe(true);
    await expect(verifyPassword(dbUser!.passwordHash!, 'strong-password-1')).resolves.toBe(true);

    const audits = await t.db.select().from(auditLog);
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      actorId: user.id,
      action: 'auth.register',
      entity: 'user',
      entityId: user.id,
    });
  });

  it('rejects duplicate email case-insensitively and under concurrent double submit', async () => {
    const { app } = createAuthApp();
    const [r1, r2] = await Promise.all([
      request(app).post('/api/auth/register').send({
        name: 'First',
        email: 'Same@Example.uz',
        password: 'password123',
      }),
      request(app).post('/api/auth/register').send({
        name: 'Second',
        email: 'same@example.uz',
        password: 'password123',
      }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);
  });
});

describe('POST /api/auth/login (postgres)', () => {
  it('signs in with valid credentials, audits success, and logs no secrets', async () => {
    const passwordHash = await hashPassword('secret-pass-99');
    const user = await insertUser(t.db, {
      email: 'login@example.uz',
      passwordHash,
      name: 'Nodir',
    });
    const { app, raw } = createAuthApp();

    const res = await request(app).post('/api/auth/login').send({
      email: '  LOGIN@example.uz ',
      password: 'secret-pass-99',
    });

    expect(res.status).toBe(200);
    expect(sessionUserSchema.parse(res.body).id).toBe(user.id);
    expect(extractCookie(res, ACCESS_COOKIE_NAME)).toBeDefined();
    expect(extractCookie(res, REFRESH_COOKIE_NAME)).toBeDefined();
    expect(raw.join('')).not.toContain('secret-pass-99');

    const audits = await t.db.select().from(auditLog);
    expect(audits[0]).toMatchObject({ actorId: user.id, action: 'auth.login' });
  });

  it('returns the same generic 401 for unknown email, wrong password, Google-only, blocked, or deleted users', async () => {
    const passwordHash = await hashPassword('valid-password-1');
    const active = await insertUser(t.db, { email: 'active@example.uz', passwordHash });
    const googleOnly = await insertUser(t.db, { email: 'google@example.uz', googleSub: 'g-1' });
    const blocked = await insertUser(t.db, {
      email: 'blocked@example.uz',
      passwordHash,
      blockedAt: new Date(),
    });
    await insertUser(t.db, {
      email: 'deleted@example.uz',
      passwordHash,
      deletedAt: new Date(),
    });

    const { app } = createAuthApp();
    const cases = [
      { email: 'nobody@example.uz', password: 'valid-password-1' },
      { email: 'active@example.uz', password: 'wrong-password' },
      { email: 'google@example.uz', password: 'valid-password-1' },
      { email: 'blocked@example.uz', password: 'valid-password-1' },
      { email: 'deleted@example.uz', password: 'valid-password-1' },
    ];

    const messages = new Set<string>();
    for (const payload of cases) {
      const res = await request(app).post('/api/auth/login').send(payload);
      expect(res.status).toBe(401);
      expect(res.headers['set-cookie']).toBeUndefined();
      messages.add(errorBody(res).error.message);
    }
    expect(messages.size).toBe(1);

    const audits = await t.db.select().from(auditLog);
    expect(audits).toHaveLength(5);
    expect(audits.map((a) => a.actorId)).toEqual([
      null,
      active.id,
      googleOnly.id,
      blocked.id,
      null,
    ]);
    expect(audits.every((a) => a.action === 'auth.login_failed')).toBe(true);
  });

  it('rate limits after 10 failed logins per (IP, email) and resets on successful login', async () => {
    const passwordHash = await hashPassword('right-password-1');
    await insertUser(t.db, { email: 'target@example.uz', passwordHash });
    await insertUser(t.db, { email: 'other@example.uz', passwordHash });

    const redis = new FakeRedisClient();
    const { app } = createAuthApp({ redis });

    for (let i = 0; i < 5; i += 1) {
      const failRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'target@example.uz', password: 'wrong-password' });
      expect(failRes.status).toBe(401);
    }

    const okRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'target@example.uz', password: 'right-password-1' });
    expect(okRes.status).toBe(200);

    for (let i = 0; i < LOGIN_FAILURE_LIMIT; i += 1) {
      const failRes = await request(app)
        .post('/api/auth/login')
        .send({
          email: i % 2 === 0 ? 'target@example.uz' : 'TARGET@example.uz',
          password: 'wrong',
        });
      expect(failRes.status).toBe(401);
    }

    const blockedRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'target@example.uz', password: 'right-password-1' });
    expect(blockedRes.status).toBe(429);
    expect(errorBody(blockedRes).error.code).toBe('RATE_LIMITED');

    const otherEmailRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'other@example.uz', password: 'right-password-1' });
    expect(otherEmailRes.status).toBe(200);
  });
});

describe('POST /api/auth/google (postgres)', () => {
  it('creates a new user from verified Google ID token and audits login', async () => {
    const now = new Date('2026-01-01T00:00:00Z');
    const { app } = createAuthApp({
      clock: () => now,
      googlePayload: {
        iss: 'https://accounts.google.com',
        aud: GOOGLE_CLIENT_ID,
        sub: 'google-sub-new',
        email: 'newgoogle@example.uz',
        email_verified: true,
        name: 'Dilnoza',
        iat: Math.floor(now.getTime() / 1000),
        exp: Math.floor(now.getTime() / 1000) + 600,
      },
    });

    const res = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'valid-google-jwt' });
    expect(res.status).toBe(200);
    const user = sessionUserSchema.parse(res.body);
    expect(user).toMatchObject({ email: 'newgoogle@example.uz', name: 'Dilnoza' });
    expect(extractCookie(res, ACCESS_COOKIE_NAME)).toBeDefined();
    expect(extractCookie(res, REFRESH_COOKIE_NAME)).toBeDefined();

    const audits = await t.db.select().from(auditLog);
    expect(audits[0]).toMatchObject({
      actorId: user.id,
      action: 'auth.login',
      after: { method: 'google' },
    });
  });

  it('links to an existing password user, clears password/resets/sessions, and allows post-link reset', async () => {
    const now = new Date('2026-01-01T00:00:00Z');
    const passwordHash = await hashPassword('existing-pass-1');
    const existing = await insertUser(t.db, {
      email: 'linked@example.uz',
      passwordHash,
      coins: 120,
      name: 'Existing User',
    });

    const { app, transport } = createAuthApp({
      clock: () => now,
      googlePayload: {
        iss: 'accounts.google.com',
        aud: GOOGLE_CLIENT_ID,
        sub: 'google-sub-linked',
        email: 'Linked@Example.uz',
        email_verified: true,
        iat: Math.floor(now.getTime() / 1000),
        exp: Math.floor(now.getTime() / 1000) + 600,
      },
    });

    const preLogin = await request(app).post('/api/auth/login').send({
      email: 'linked@example.uz',
      password: 'existing-pass-1',
    });
    expect(preLogin.status).toBe(200);
    const oldRefresh = extractCookie(preLogin, REFRESH_COOKIE_NAME)!;

    await request(app).post('/api/auth/password/forgot').send({ email: 'linked@example.uz' });
    const oldResetToken = extractResetToken(transport.sent[0]!.text);

    const res = await request(app).post('/api/auth/google').send({ credential: 'id-token' });
    expect(res.status).toBe(200);
    expect(sessionUserSchema.parse(res.body)).toMatchObject({
      id: existing.id,
      coins: 120,
      name: 'Existing User',
    });

    const [reloaded] = await t.db.select().from(users).where(eq(users.id, existing.id));
    expect(reloaded!.googleSub).toBe('google-sub-linked');
    expect(reloaded!.passwordHash).toBeNull();

    expect(
      (
        await request(app).post('/api/auth/login').send({
          email: 'linked@example.uz',
          password: 'existing-pass-1',
        })
      ).status,
    ).toBe(401);

    expect(
      (
        await request(app)
          .post('/api/auth/refresh')
          .set('Cookie', `${REFRESH_COOKIE_NAME}=${oldRefresh}`)
      ).status,
    ).toBe(401);

    expect(
      (
        await request(app)
          .post('/api/auth/password/reset')
          .send({ token: oldResetToken, password: 'new-password-1' })
      ).status,
    ).toBe(422);

    const audits = await t.db.select().from(auditLog);
    expect(audits.some((a) => a.actorId === existing.id && a.action === 'auth.google_link')).toBe(
      true,
    );
    expect(
      audits.some(
        (a) =>
          a.actorId === existing.id &&
          a.action === 'auth.login' &&
          (a.after as { method?: string } | null)?.method === 'google',
      ),
    ).toBe(true);

    await request(app).post('/api/auth/password/forgot').send({ email: 'linked@example.uz' });
    const newResetToken = extractResetToken(transport.sent[1]!.text);
    expect(
      (
        await request(app)
          .post('/api/auth/password/reset')
          .send({ token: newResetToken, password: 'post-link-pass-1' })
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app).post('/api/auth/login').send({
          email: 'linked@example.uz',
          password: 'post-link-pass-1',
        })
      ).status,
    ).toBe(200);
  });

  it('handles concurrent same-sub Google link without wiping either new session', async () => {
    const now = new Date('2026-01-01T00:00:00Z');
    const existing = await insertUser(t.db, {
      email: 'race-link@example.uz',
      passwordHash: await hashPassword('existing-pass-1'),
      name: 'Race User',
    });

    const { app } = createAuthApp({
      clock: () => now,
      googlePayload: {
        iss: 'https://accounts.google.com',
        aud: GOOGLE_CLIENT_ID,
        sub: 'google-sub-race',
        email: 'race-link@example.uz',
        email_verified: true,
        iat: Math.floor(now.getTime() / 1000),
        exp: Math.floor(now.getTime() / 1000) + 600,
      },
    });

    const [r1, r2] = await Promise.all([
      request(app).post('/api/auth/google').send({ credential: 'tok-1' }),
      request(app).post('/api/auth/google').send({ credential: 'tok-2' }),
    ]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);

    const ref1 = extractCookie(r1, REFRESH_COOKIE_NAME)!;
    const ref2 = extractCookie(r2, REFRESH_COOKIE_NAME)!;
    expect(ref1).toBeDefined();
    expect(ref2).toBeDefined();

    const [rot1, rot2] = await Promise.all([
      request(app).post('/api/auth/refresh').set('Cookie', `${REFRESH_COOKIE_NAME}=${ref1}`),
      request(app).post('/api/auth/refresh').set('Cookie', `${REFRESH_COOKIE_NAME}=${ref2}`),
    ]);
    expect(rot1.status).toBe(200);
    expect(rot2.status).toBe(200);

    const linkAudits = await t.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'auth.google_link'));
    expect(linkAudits).toHaveLength(1);
    expect(linkAudits[0]!.actorId).toBe(existing.id);
  });

  it('rejects blocked users, wrong audience, unverified email, and missing client config', async () => {
    const now = new Date('2026-01-01T00:00:00Z');
    await insertUser(t.db, {
      email: 'blocked-g@example.uz',
      googleSub: 'g-blocked',
      blockedAt: new Date(),
    });

    const blockedApp = createAuthApp({
      clock: () => now,
      googlePayload: {
        iss: 'https://accounts.google.com',
        aud: GOOGLE_CLIENT_ID,
        sub: 'g-blocked',
        email: 'blocked-g@example.uz',
        email_verified: true,
        iat: Math.floor(now.getTime() / 1000),
        exp: Math.floor(now.getTime() / 1000) + 600,
      },
    }).app;
    const blockedRes = await request(blockedApp)
      .post('/api/auth/google')
      .send({ credential: 'tok' });
    expect(blockedRes.status).toBe(401);
    expect(blockedRes.headers['set-cookie']).toBeUndefined();

    const badAudApp = createAuthApp({
      clock: () => now,
      googlePayload: {
        iss: 'https://accounts.google.com',
        aud: 'wrong-aud',
        sub: 'g-new',
        email: 'x@example.uz',
        email_verified: true,
        iat: Math.floor(now.getTime() / 1000),
        exp: Math.floor(now.getTime() / 1000) + 600,
      },
    }).app;
    expect(
      (await request(badAudApp).post('/api/auth/google').send({ credential: 'tok' })).status,
    ).toBe(401);

    const unverifiedApp = createAuthApp({
      clock: () => now,
      googlePayload: {
        iss: 'https://accounts.google.com',
        aud: GOOGLE_CLIENT_ID,
        sub: 'g-new',
        email: 'x@example.uz',
        email_verified: false,
        iat: Math.floor(now.getTime() / 1000),
        exp: Math.floor(now.getTime() / 1000) + 600,
      },
    }).app;
    expect(
      (await request(unverifiedApp).post('/api/auth/google').send({ credential: 'tok' })).status,
    ).toBe(401);

    const unconfiguredApp = createAuthApp({ googleClientId: undefined }).app;
    expect(
      (await request(unconfiguredApp).post('/api/auth/google').send({ credential: 'tok' })).status,
    ).toBe(503);
  });
});

describe('POST /api/auth/refresh and /api/auth/logout (postgres)', () => {
  it('rotates refresh tokens, revokes the whole family on reuse, and blocks further refreshes', async () => {
    const { app, lines } = createAuthApp();
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Refresh User',
      email: 'refresh@example.uz',
      password: 'password123',
    });
    const r1 = extractCookie(reg, REFRESH_COOKIE_NAME)!;

    const ref1 = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${r1}`);
    expect(ref1.status).toBe(200);
    expect(ref1.body).toEqual({ ok: true });
    const r2 = extractCookie(ref1, REFRESH_COOKIE_NAME)!;
    expect(r2).toBeDefined();
    expect(r2).not.toBe(r1);

    const replay = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${r1}`);
    expect(replay.status).toBe(401);
    expect(lines.some((l) => l.msg === 'refresh token reuse detected')).toBe(true);

    const afterReuse = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${r2}`);
    expect(afterReuse.status).toBe(401);
  });

  it('revokes family and clears cookies on logout, auditing authenticated user', async () => {
    const { app } = createAuthApp();
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Logout User',
      email: 'logout@example.uz',
      password: 'password123',
    });
    const cookies = cookiePair(reg);
    const r1 = extractCookie(reg, REFRESH_COOKIE_NAME)!;

    const logoutRes = await request(app).post('/api/auth/logout').set('Cookie', cookies);
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body).toEqual({ ok: true });
    const cleared = (logoutRes.headers['set-cookie'] as unknown as string[]).join(';');
    expect(cleared).toContain(`${ACCESS_COOKIE_NAME}=;`);
    expect(cleared).toContain(`${REFRESH_COOKIE_NAME}=;`);

    const postLogoutRefresh = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${r1}`);
    expect(postLogoutRefresh.status).toBe(401);

    const audits = await t.db.select().from(auditLog);
    expect(audits.map((a) => a.action)).toEqual(['auth.register', 'auth.logout']);

    const guestLogout = await request(app).post('/api/auth/logout');
    expect(guestLogout.status).toBe(200);
    expect(guestLogout.body).toEqual({ ok: true });
  });
});

describe('POST /api/auth/password/forgot and /reset (postgres)', () => {
  it('returns identical 200 for known/unknown emails, enforces 3/hr rate limit, single-use, and 30m expiry', async () => {
    let now = new Date('2026-01-01T10:00:00Z');
    const oldPasswordHash = await hashPassword('old-password-1');
    const user = await insertUser(t.db, {
      email: 'reset@example.uz',
      passwordHash: oldPasswordHash,
      locale: 'en',
    });

    const { app, transport, raw } = createAuthApp({ clock: () => now });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'reset@example.uz',
      password: 'old-password-1',
    });
    const sessionRefresh = extractCookie(loginRes, REFRESH_COOKIE_NAME)!;

    const unknownRes = await request(app)
      .post('/api/auth/password/forgot')
      .send({ email: 'nobody@example.uz' });
    expect(unknownRes.status).toBe(200);
    expect(unknownRes.body).toEqual({ ok: true });
    expect(transport.sent).toHaveLength(0);

    const forgot1 = await request(app)
      .post('/api/auth/password/forgot')
      .send({ email: 'Reset@Example.uz' });
    expect(forgot1.status).toBe(200);
    expect(forgot1.body).toEqual(unknownRes.body);
    expect(transport.sent).toHaveLength(1);
    expect(transport.sent[0]!.text).toContain('/en/parol-tiklash?token=');
    const firstToken = extractResetToken(transport.sent[0]!.text);
    expect(raw.join('')).not.toContain(firstToken);

    const forgot2 = await request(app)
      .post('/api/auth/password/forgot')
      .send({ email: 'reset@example.uz' });
    expect(forgot2.status).toBe(200);
    expect(transport.sent).toHaveLength(2);
    const secondToken = extractResetToken(transport.sent[1]!.text);
    expect(secondToken).not.toBe(firstToken);

    const forgot3 = await request(app)
      .post('/api/auth/password/forgot')
      .send({ email: 'reset@example.uz' });
    expect(forgot3.status).toBe(200);
    const thirdToken = extractResetToken(transport.sent[2]!.text);

    const forgot4 = await request(app)
      .post('/api/auth/password/forgot')
      .send({ email: 'reset@example.uz' });
    expect(forgot4.status).toBe(429);
    expect(errorBody(forgot4).error.code).toBe('RATE_LIMITED');

    const staleTokenRes = await request(app)
      .post('/api/auth/password/reset')
      .send({ token: firstToken, password: 'new-password-2' });
    expect(staleTokenRes.status).toBe(422);

    now = new Date(now.getTime() + PASSWORD_RESET_TTL_MINUTES * 60_000 - 1);
    const [resetFirst, resetSecond] = await Promise.all([
      request(app)
        .post('/api/auth/password/reset')
        .send({ token: thirdToken, password: 'new-password-2' }),
      request(app)
        .post('/api/auth/password/reset')
        .send({ token: thirdToken, password: 'new-password-3' }),
    ]);
    expect([resetFirst.status, resetSecond.status].sort()).toEqual([200, 422]);
    const winningPassword = resetFirst.status === 200 ? 'new-password-2' : 'new-password-3';

    const replayReset = await request(app)
      .post('/api/auth/password/reset')
      .send({ token: thirdToken, password: 'new-password-4' });
    expect(replayReset.status).toBe(422);

    const oldRefreshAfterReset = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${sessionRefresh}`);
    expect(oldRefreshAfterReset.status).toBe(401);

    const oldLogin = await request(app).post('/api/auth/login').send({
      email: 'reset@example.uz',
      password: 'old-password-1',
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post('/api/auth/login').send({
      email: 'reset@example.uz',
      password: winningPassword,
    });
    expect(newLogin.status).toBe(200);

    const [row] = await t.db
      .select()
      .from(passwordResets)
      .where(eq(passwordResets.tokenHash, hashToken(thirdToken)));
    expect(row!.usedAt).not.toBeNull();

    const resetAudits = await t.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'auth.password_reset'));
    expect(resetAudits).toHaveLength(1);
    expect(resetAudits[0]!.actorId).toBe(user.id);
  });

  it('rejects reset token at exact 30 minute expiration boundary', async () => {
    let now = new Date('2026-01-01T10:00:00Z');
    await insertUser(t.db, {
      email: 'expire@example.uz',
      passwordHash: await hashPassword('old-password-1'),
      locale: 'uz',
    });
    const { app, transport } = createAuthApp({ clock: () => now });

    await request(app).post('/api/auth/password/forgot').send({ email: 'expire@example.uz' });
    expect(transport.sent[0]!.text).toContain('https://myhuquqpro.uz/parol-tiklash?token=');
    const token = extractResetToken(transport.sent[0]!.text);

    now = new Date(now.getTime() + PASSWORD_RESET_TTL_MINUTES * 60_000);
    const expiredRes = await request(app)
      .post('/api/auth/password/reset')
      .send({ token, password: 'new-password-1' });
    expect(expiredRes.status).toBe(422);
    expect(errorBody(expiredRes).error.code).toBe('VALIDATION_ERROR');
  });

  it('does not reset or send mail for blocked users', async () => {
    const blocked = await insertUser(t.db, {
      email: 'blocked-reset@example.uz',
      passwordHash: await hashPassword('old-password-1'),
      blockedAt: new Date(),
    });
    const { app, transport } = createAuthApp();

    const forgotRes = await request(app)
      .post('/api/auth/password/forgot')
      .send({ email: 'blocked-reset@example.uz' });
    expect(forgotRes.status).toBe(200);
    expect(transport.sent).toHaveLength(0);

    const rows = await t.db
      .select()
      .from(passwordResets)
      .where(eq(passwordResets.userId, blocked.id));
    expect(rows).toHaveLength(0);

    for (let i = 0; i < PASSWORD_RESET_EMAIL_LIMIT - 1; i += 1) {
      expect(
        (
          await request(app)
            .post('/api/auth/password/forgot')
            .send({ email: 'blocked-reset@example.uz' })
        ).status,
      ).toBe(200);
    }
    expect(
      (
        await request(app)
          .post('/api/auth/password/forgot')
          .send({ email: 'blocked-reset@example.uz' })
      ).status,
    ).toBe(429);
  });
});
