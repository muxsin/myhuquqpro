import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { insertAttempt, insertTopic, insertUser } from '../../../tests/helpers/db-fixtures.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { findUserLevel } from '../../core/attempts/user-level.js';
import { hashPassword } from '../../core/auth/password.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import { ACCESS_COOKIE_NAME, DEV_JWT_ACCESS_SECRET } from '../../core/config/constants.js';
import type { NewAttempt } from '../../core/db/schema/activity.js';
import { questions } from '../../core/db/schema/content.js';
import { attemptViewSchema } from '../practice/attempts.schema.js';
import { sessionUserSchema } from './users.schema.js';

const t = useTestDb();

const finished = (
  userId: string,
  kind: NewAttempt['kind'],
  percent: number,
  overrides: Partial<NewAttempt> = {},
) =>
  insertAttempt(t.db, {
    userId,
    kind,
    percent,
    status: 'finished',
    finishedAt: new Date(),
    ...overrides,
  });

async function accessCookie(userId: string): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role: 'user' },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

describe('findUserLevel (postgres)', () => {
  it('is null without attempts and ignores every kind except demo and exam', async () => {
    const user = await insertUser(t.db);
    expect(await findUserLevel(t.db, user.id)).toBeNull();

    for (const kind of [
      'practice',
      'notebook',
      'course_s2',
      'course_s3',
      'duel',
      'legal_en',
    ] as const) {
      await finished(user.id, kind, 100);
    }
    expect(await findUserLevel(t.db, user.id)).toBeNull();
  });

  it('picks the best of demo and exam and never drops on a worse result', async () => {
    const user = await insertUser(t.db);
    await finished(user.id, 'demo', 0);
    expect(await findUserLevel(t.db, user.id)).toEqual({ percent: 0, grade: 'not_ready' });
    await finished(user.id, 'demo', 52);
    expect(await findUserLevel(t.db, user.id)).toEqual({ percent: 52, grade: 'C+' });
    await finished(user.id, 'exam', 80);
    expect(await findUserLevel(t.db, user.id)).toEqual({ percent: 80, grade: 'A' });
    await finished(user.id, 'demo', 79);
    expect(await findUserLevel(t.db, user.id)).toEqual({ percent: 80, grade: 'A' });
  });

  it('ignores retries, unfinished attempts and other people', async () => {
    const user = await insertUser(t.db);
    const other = await insertUser(t.db);
    const original = await finished(user.id, 'demo', 40);
    const retry = await finished(user.id, 'demo', 96, { retryOf: original.id });
    await finished(user.id, 'demo', 100, { retryOf: retry.id });
    await insertAttempt(t.db, { userId: user.id, kind: 'demo', status: 'expired' });
    await insertAttempt(t.db, { userId: user.id, kind: 'exam', status: 'active' });
    await finished(other.id, 'exam', 100);
    await insertAttempt(t.db, {
      kind: 'demo',
      percent: 100,
      status: 'finished',
      finishedAt: new Date(),
    });

    expect(await findUserLevel(t.db, user.id)).toEqual({ percent: 40, grade: 'C' });
  });
});

describe('SessionUser level (postgres)', () => {
  it('is returned by login, GET /api/auth/me and PATCH /api/me', async () => {
    const user = await insertUser(t.db, {
      email: 'level@example.uz',
      passwordHash: await hashPassword('strong-password-1'),
      bestPercent: 100,
      bestGrade: 'A+',
    });
    await finished(user.id, 'practice', 100);
    await finished(user.id, 'exam', 61);
    const cookie = await accessCookie(user.id);
    const { app } = buildTestApp({ db: t.handle });

    const responses = [
      await request(app)
        .post('/api/auth/login')
        .send({ email: 'level@example.uz', password: 'strong-password-1' }),
      await request(app).get('/api/auth/me').set('Cookie', cookie),
      await request(app).patch('/api/me').set('Cookie', cookie).send({}),
      await request(app).patch('/api/me').set('Cookie', cookie).send({ name: 'Yangi ism' }),
    ];
    for (const res of responses) {
      expect(res.status).toBe(200);
      expect(sessionUserSchema.parse(res.body)).toMatchObject({
        bestPercent: 100,
        bestGrade: 'A+',
        level: { percent: 61, grade: 'B' },
      });
    }
  });

  it('is fresh right after a demo is finished and does not move on its retry', async () => {
    const topic = await insertTopic(t.db);
    await t.db.insert(questions).values(
      Array.from({ length: 4 }, (_, i) => ({
        id: `level_q_${i + 1}`,
        topicId: topic.id,
        type: 'mcq' as const,
        bank: 'practice' as const,
        text: { uz: 'Savol' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
      })),
    );
    const user = await insertUser(t.db);
    const cookie = await accessCookie(user.id);
    const { app } = buildTestApp({ db: t.handle });

    const loadMe = async () =>
      sessionUserSchema.parse((await request(app).get('/api/auth/me').set('Cookie', cookie)).body);
    const run = async (body: Record<string, unknown>, correctCount: number) => {
      const created = await request(app).post('/api/attempts').set('Cookie', cookie).send(body);
      expect(created.status).toBe(201);
      const attempt = attemptViewSchema.parse(created.body);
      for (const item of attempt.items.slice(0, correctCount)) {
        const selectedIndex = item.options!.findIndex((option) => option.uz === 'A');
        const answered = await request(app)
          .post(`/api/attempts/${attempt.id}/answers`)
          .set('Cookie', cookie)
          .send({ position: item.position, answer: { selectedIndex } });
        expect(answered.status).toBe(200);
      }
      const before = await loadMe();
      const done = await request(app)
        .post(`/api/attempts/${attempt.id}/finish`)
        .set('Cookie', cookie);
      expect(done.status).toBe(200);
      return { id: attempt.id, before };
    };

    const demo = await run({ kind: 'demo' }, 2);
    expect(demo.before.level).toBeNull();
    expect((await loadMe()).level).toEqual({ percent: 50, grade: 'C+' });

    await run({ kind: 'demo', retryOf: demo.id }, 4);
    const after = await loadMe();
    expect(after.bestPercent).toBe(100);
    expect(after.level).toEqual({ percent: 50, grade: 'C+' });
  });
});
