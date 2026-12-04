import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { insertAttempt, insertTopic, insertUser } from '../../../tests/helpers/db-fixtures.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import {
  ACCESS_COOKIE_NAME,
  DEV_JWT_ACCESS_SECRET,
  RESULTS_PAGE_SIZE,
} from '../../core/config/constants.js';
import { resultsResponseSchema } from './results.schema.js';

const t = useTestDb();

async function makeAccessCookie(userId: string): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role: 'user' },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

describe('GET /api/me/results (postgres)', () => {
  it('returns 401 for guest and blocked user', async () => {
    const { app } = buildTestApp({ db: t.handle });

    const guestRes = await request(app).get('/api/me/results');
    expect(guestRes.status).toBe(401);
    expect(errorBody(guestRes).error.code).toBe('UNAUTHORIZED');

    const blocked = await insertUser(t.db, { email: 'blk@example.uz', blockedAt: new Date() });
    const blockedRes = await request(app)
      .get('/api/me/results')
      .set('Cookie', await makeAccessCookie(blocked.id));
    expect(blockedRes.status).toBe(401);
    expect(errorBody(blockedRes).error.code).toBe('UNAUTHORIZED');
  });

  it('returns empty items and null nextCursor when user has no finished attempts', async () => {
    const user = await insertUser(t.db, { email: 'empty@example.uz' });
    await insertAttempt(t.db, { userId: user.id, status: 'active' });
    await insertAttempt(t.db, { userId: user.id, status: 'expired' });

    const { app } = buildTestApp({ db: t.handle });
    const res = await request(app)
      .get('/api/me/results')
      .set('Cookie', await makeAccessCookie(user.id));

    expect(res.status).toBe(200);
    expect(resultsResponseSchema.parse(res.body)).toEqual({ items: [], nextCursor: null });
  });

  it('paginates finished attempts newest first across pages with tied timestamps and isolates user', async () => {
    const user = await insertUser(t.db, { email: 'history@example.uz' });
    const otherUser = await insertUser(t.db, { email: 'other@example.uz' });
    const topic = await insertTopic(t.db, { id: 'topic_hist', name: { uz: 'Jinoyat huquqi' } });

    await insertAttempt(t.db, {
      userId: otherUser.id,
      status: 'finished',
      finishedAt: new Date('2026-12-01T12:00:00.000Z'),
      correctCount: 25,
      percent: 100,
      grade: 'A+',
    });
    await insertAttempt(t.db, { userId: user.id, status: 'active' });

    const totalFinished = 25;
    const baseMs = new Date('2026-06-01T00:00:00.000Z').getTime();
    const createdIds: string[] = [];

    for (let i = 0; i < totalFinished; i += 1) {
      const finishedAt =
        i >= 18 && i <= 21 ? new Date(baseMs + 19_000) : new Date(baseMs + i * 1_000);
      const attempt = await insertAttempt(t.db, {
        userId: user.id,
        kind: i % 2 === 0 ? 'practice' : 'demo',
        topicId: i % 2 === 0 ? topic.id : null,
        status: 'finished',
        startedAt: new Date(finishedAt.getTime() - 60_000),
        finishedAt,
        questionCount: 25,
        correctCount: 20,
        percent: 80,
        grade: 'A',
        coinsAwarded: 50,
        xpAwarded: 50,
      });
      createdIds.push(attempt.id);
    }

    const cookie = await makeAccessCookie(user.id);
    const { app } = buildTestApp({ db: t.handle });

    const page1Res = await request(app).get('/api/me/results').set('Cookie', cookie);
    expect(page1Res.status).toBe(200);
    expect(page1Res.headers['cache-control']).toBe('no-store');
    const page1 = resultsResponseSchema.parse(page1Res.body);
    expect(page1.items).toHaveLength(RESULTS_PAGE_SIZE);
    expect(page1.nextCursor).not.toBeNull();
    expect(page1.items[0]?.id).toBe(createdIds[24]);
    expect(page1.items[0]?.topicName).toEqual({ uz: 'Jinoyat huquqi' });

    const page2Res = await request(app)
      .get(`/api/me/results?cursor=${encodeURIComponent(page1.nextCursor!)}`)
      .set('Cookie', cookie);
    expect(page2Res.status).toBe(200);
    const page2 = resultsResponseSchema.parse(page2Res.body);
    expect(page2.items).toHaveLength(totalFinished - RESULTS_PAGE_SIZE);
    expect(page2.nextCursor).toBeNull();

    const returnedIds = [...page1.items, ...page2.items].map((item) => item.id);
    expect(new Set(returnedIds).size).toBe(totalFinished);
    for (const id of createdIds) {
      expect(returnedIds).toContain(id);
    }
  });
});
