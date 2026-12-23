import { eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { insertUser } from '../../../tests/helpers/db-fixtures.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import { ACCESS_COOKIE_NAME, DEV_JWT_ACCESS_SECRET } from '../../core/config/constants.js';
import { users } from '../../core/db/schema/accounts.js';
import { sessionUserSchema } from './users.schema.js';

const t = useTestDb();

async function makeAccessCookie(userId: string, role: 'user' | 'admin' = 'user'): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

describe('GET /api/auth/me & PATCH /api/me (postgres)', () => {
  it('returns 401 for guest, blocked user, and deleted user', async () => {
    const { app } = buildTestApp({ db: t.handle });

    const guestMe = await request(app).get('/api/auth/me');
    expect(guestMe.status).toBe(401);
    expect(errorBody(guestMe).error.code).toBe('UNAUTHORIZED');

    const guestPatch = await request(app).patch('/api/me').send({ name: 'Updated' });
    expect(guestPatch.status).toBe(401);
    expect(errorBody(guestPatch).error.code).toBe('UNAUTHORIZED');

    const blockedUser = await insertUser(t.db, {
      email: 'blocked@example.uz',
      blockedAt: new Date(),
    });
    const blockedCookie = await makeAccessCookie(blockedUser.id);

    const blockedMe = await request(app).get('/api/auth/me').set('Cookie', blockedCookie);
    expect(blockedMe.status).toBe(401);
    expect(errorBody(blockedMe).error.code).toBe('UNAUTHORIZED');
    expect(blockedMe.headers['set-cookie']).toBeDefined();

    const blockedPatch = await request(app)
      .patch('/api/me')
      .set('Cookie', blockedCookie)
      .send({ name: 'Still Blocked' });
    expect(blockedPatch.status).toBe(401);
    expect(errorBody(blockedPatch).error.code).toBe('UNAUTHORIZED');

    const deletedUser = await insertUser(t.db, {
      email: 'deleted@example.uz',
      deletedAt: new Date(),
    });
    const deletedCookie = await makeAccessCookie(deletedUser.id);

    const deletedMe = await request(app).get('/api/auth/me').set('Cookie', deletedCookie);
    expect(deletedMe.status).toBe(401);
    expect(errorBody(deletedMe).error.code).toBe('UNAUTHORIZED');
  });

  it('returns SessionUser DTO on GET /api/auth/me', async () => {
    const proUntil = new Date('2026-11-15T10:00:00.000Z');
    const user = await insertUser(t.db, {
      email: 'student@example.uz',
      name: 'Aziza',
      role: 'user',
      locale: 'ru',
      proUntil,
      coins: 250,
      xp: 900,
      attemptsCount: 3,
      bestPercent: 88,
      bestGrade: 'B+',
    });
    const cookie = await makeAccessCookie(user.id);
    const { app } = buildTestApp({ db: t.handle });

    const res = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(sessionUserSchema.parse(res.body)).toEqual({
      id: user.id,
      email: 'student@example.uz',
      name: 'Aziza',
      role: 'user',
      isOwner: false,
      locale: 'ru',
      proUntil: '2026-11-15T10:00:00.000Z',
      coins: 250,
      xp: 900,
      rank: {
        key: 'yuriskonsult',
        label: 'Yuriskonsult',
        icon: 'briefcase',
        minXp: 800,
        nextMinXp: 1200,
        nextLabel: 'Notarius',
      },
      attemptsCount: 3,
      bestPercent: 88,
      bestGrade: 'B+',
      level: null,
    });
  });

  it('returns 422 VALIDATION_ERROR for invalid name or locale on PATCH /api/me', async () => {
    const user = await insertUser(t.db, { email: 'val@example.uz', name: 'Valid Name' });
    const cookie = await makeAccessCookie(user.id);
    const { app } = buildTestApp({ db: t.handle });

    for (const badBody of [
      { name: 'A' },
      { name: '   ' },
      { name: 'x'.repeat(61) },
      { locale: 'de' },
      { locale: 123 },
    ]) {
      const res = await request(app).patch('/api/me').set('Cookie', cookie).send(badBody);
      expect(res.status).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('updates name and locale, supports empty no-op, and strips privileged fields', async () => {
    const user = await insertUser(t.db, {
      email: 'edit@example.uz',
      name: 'Old Name',
      locale: 'uz',
      coins: 100,
    });
    const cookie = await makeAccessCookie(user.id);
    const { app } = buildTestApp({ db: t.handle });

    const noopRes = await request(app).patch('/api/me').set('Cookie', cookie).send({});
    expect(noopRes.status).toBe(200);
    expect(sessionUserSchema.parse(noopRes.body)).toMatchObject({
      id: user.id,
      name: 'Old Name',
      locale: 'uz',
    });

    const nameOnlyRes = await request(app).patch('/api/me').set('Cookie', cookie).send({
      name: '  New Name  ',
      role: 'admin',
      isOwner: true,
      coins: 99999,
      xp: 99999,
      proUntil: '2099-01-01T00:00:00.000Z',
    });
    expect(nameOnlyRes.status).toBe(200);
    expect(sessionUserSchema.parse(nameOnlyRes.body)).toMatchObject({
      id: user.id,
      name: 'New Name',
      locale: 'uz',
      role: 'user',
      isOwner: false,
      coins: 100,
      xp: 0,
      proUntil: null,
    });

    const localeOnlyRes = await request(app)
      .patch('/api/me')
      .set('Cookie', cookie)
      .send({ locale: 'en' });
    expect(localeOnlyRes.status).toBe(200);
    expect(sessionUserSchema.parse(localeOnlyRes.body)).toMatchObject({
      id: user.id,
      name: 'New Name',
      locale: 'en',
    });

    const xssAndSqlName = `<img onerror=alert(1)>'; DROP TABLE users; --`;
    const bothRes = await request(app)
      .patch('/api/me')
      .set('Cookie', cookie)
      .send({ name: `  ${xssAndSqlName}  `, locale: 'ru' });
    expect(bothRes.status).toBe(200);
    expect(sessionUserSchema.parse(bothRes.body)).toMatchObject({
      id: user.id,
      name: xssAndSqlName,
      locale: 'ru',
    });

    const [persisted] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(persisted?.name).toBe(xssAndSqlName);
    expect(persisted?.locale).toBe('ru');
    expect(persisted?.role).toBe('user');
    expect(persisted?.isOwner).toBe(false);
    expect(persisted?.coins).toBe(100);
  });
});
