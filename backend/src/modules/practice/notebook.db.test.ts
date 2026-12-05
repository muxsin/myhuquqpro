import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { insertAttempt, insertTopic, insertUser } from '../../../tests/helpers/db-fixtures.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import { ACCESS_COOKIE_NAME, DEV_JWT_ACCESS_SECRET } from '../../core/config/constants.js';
import { attemptItems, attempts, userQuestionState } from '../../core/db/schema/activity.js';
import { questions } from '../../core/db/schema/content.js';
import {
  notebookClearResponseSchema,
  notebookRemoveWrongResponseSchema,
  notebookResponseSchema,
  notebookSavedResponseSchema,
} from './notebook.schema.js';

const t = useTestDb();

async function makeAccessCookie(userId: string): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role: 'user' },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

describe('notebook endpoints (postgres)', () => {
  it('returns 401 for guest and blocked user', async () => {
    const { app } = buildTestApp({ db: t.handle });

    const guestRes = await request(app).get('/api/me/notebook?tab=wrong');
    expect(guestRes.status).toBe(401);
    expect(errorBody(guestRes).error.code).toBe('UNAUTHORIZED');

    const blocked = await insertUser(t.db, { email: 'blk@example.uz', blockedAt: new Date() });
    const blockedCookie = await makeAccessCookie(blocked.id);

    const blockedRes = await request(app)
      .put('/api/me/notebook/saved/q_1')
      .set('Cookie', blockedCookie);
    expect(blockedRes.status).toBe(401);
    expect(errorBody(blockedRes).error.code).toBe('UNAUTHORIZED');
  });

  it('returns 404 when starring missing, inactive, or deleted question', async () => {
    const user = await insertUser(t.db, { email: 'nb@example.uz' });
    const topic = await insertTopic(t.db, { id: 'topic_nb', name: { uz: 'Huquq' } });
    await t.db.insert(questions).values([
      {
        id: 'q_inactive',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Inactive' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: false,
      },
      {
        id: 'q_deleted',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Deleted' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
        deletedAt: new Date(),
      },
    ]);

    const cookie = await makeAccessCookie(user.id);
    const { app } = buildTestApp({ db: t.handle });

    for (const id of ['q_missing', 'q_inactive', 'q_deleted']) {
      const res = await request(app).put(`/api/me/notebook/saved/${id}`).set('Cookie', cookie);
      expect(res.status).toBe(404);
      expect(errorBody(res).error.code).toBe('NOT_FOUND');
    }
  });

  it('lists wrong/saved ordered newest first, stars/unstars, removes wrong, and clears tabs per user', async () => {
    const user = await insertUser(t.db, { email: 'owner@example.uz' });
    const otherUser = await insertUser(t.db, { email: 'other@example.uz' });
    const topic = await insertTopic(t.db, { id: 'topic_1', name: { uz: 'Konstitutsiya' } });

    await t.db.insert(questions).values([
      {
        id: 'q_1',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Birinchi savol' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 2,
        explanation: { uz: 'Izoh 1' },
        isActive: true,
      },
      {
        id: 'q_2',
        topicId: topic.id,
        type: 'open',
        bank: 'cert_open',
        text: { uz: 'Ikkinchi savol' },
        acceptedAnswers: ['javob'],
        displayAnswer: { uz: 'Javob' },
        explanation: { uz: 'Izoh 2' },
        isActive: true,
      },
      {
        id: 'q_hidden_inactive',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Yashirin' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: false,
      },
    ]);

    const t1 = new Date('2026-01-01T10:00:00.000Z');
    const t2 = new Date('2026-01-01T12:00:00.000Z');
    await t.db.insert(userQuestionState).values([
      { userId: user.id, questionId: 'q_1', wrongAt: t1, seenAt: t1 },
      { userId: user.id, questionId: 'q_2', wrongAt: t2, seenAt: t2 },
      { userId: user.id, questionId: 'q_hidden_inactive', wrongAt: t2, savedAt: t2 },
      { userId: otherUser.id, questionId: 'q_1', wrongAt: t2, savedAt: t2 },
    ]);

    const cookie = await makeAccessCookie(user.id);
    const { app } = buildTestApp({ db: t.handle });

    const starRes = await request(app).put('/api/me/notebook/saved/q_1').set('Cookie', cookie);
    expect(starRes.status).toBe(200);
    expect(notebookSavedResponseSchema.parse(starRes.body)).toEqual({ saved: true });

    const wrongRes = await request(app).get('/api/me/notebook?tab=wrong').set('Cookie', cookie);
    expect(wrongRes.status).toBe(200);
    const wrongBody = notebookResponseSchema.parse(wrongRes.body);
    expect(wrongBody.counts).toEqual({ wrong: 2, saved: 1 });
    expect(wrongBody.items.map((item) => item.questionId)).toEqual(['q_2', 'q_1']);
    expect(wrongBody.items[0]).toMatchObject({
      questionId: 'q_2',
      topicId: topic.id,
      topicName: { uz: 'Konstitutsiya' },
      type: 'open',
      displayAnswer: { uz: 'Javob' },
      explanation: { uz: 'Izoh 2' },
    });
    expect(wrongBody.items[1]).toMatchObject({
      questionId: 'q_1',
      correctIndex: 2,
      wrongAt: t1.toISOString(),
    });
    expect(wrongBody.items[1]?.savedAt).not.toBeNull();

    const savedRes = await request(app).get('/api/me/notebook?tab=saved').set('Cookie', cookie);
    expect(savedRes.status).toBe(200);
    const savedBody = notebookResponseSchema.parse(savedRes.body);
    expect(savedBody.items.map((item) => item.questionId)).toEqual(['q_1']);

    const unstarRes = await request(app).delete('/api/me/notebook/saved/q_1').set('Cookie', cookie);
    expect(unstarRes.status).toBe(200);
    expect(notebookSavedResponseSchema.parse(unstarRes.body)).toEqual({ saved: false });

    const [q1StateAfterUnstar] = await t.db
      .select()
      .from(userQuestionState)
      .where(and(eq(userQuestionState.userId, user.id), eq(userQuestionState.questionId, 'q_1')));
    expect(q1StateAfterUnstar?.savedAt).toBeNull();
    expect(q1StateAfterUnstar?.wrongAt).toEqual(t1);

    await request(app).put('/api/me/notebook/saved/q_1').set('Cookie', cookie);

    const removeWrongRes = await request(app)
      .delete('/api/me/notebook/wrong/q_1')
      .set('Cookie', cookie);
    expect(removeWrongRes.status).toBe(200);
    expect(notebookRemoveWrongResponseSchema.parse(removeWrongRes.body)).toEqual({ ok: true });

    const clearWrongRes = await request(app)
      .delete('/api/me/notebook?tab=wrong')
      .set('Cookie', cookie);
    expect(clearWrongRes.status).toBe(200);
    expect(notebookClearResponseSchema.parse(clearWrongRes.body)).toEqual({ cleared: 2 });

    const afterClearWrong = await request(app)
      .get('/api/me/notebook?tab=saved')
      .set('Cookie', cookie);
    expect(notebookResponseSchema.parse(afterClearWrong.body).counts).toEqual({
      wrong: 0,
      saved: 1,
    });

    const clearSavedRes = await request(app)
      .delete('/api/me/notebook?tab=saved')
      .set('Cookie', cookie);
    expect(clearSavedRes.status).toBe(200);
    expect(notebookClearResponseSchema.parse(clearSavedRes.body)).toEqual({ cleared: 2 });

    const [otherState] = await t.db
      .select()
      .from(userQuestionState)
      .where(
        and(eq(userQuestionState.userId, otherUser.id), eq(userQuestionState.questionId, 'q_1')),
      );
    expect(otherState?.wrongAt).toEqual(t2);
    expect(otherState?.savedAt).toEqual(t2);
  });

  it('forbids starring unseen questions (403) and redacts keys for unsolved/unwronged or active-attempt items', async () => {
    const user = await insertUser(t.db, { email: 'guard@example.uz' });
    const topic = await insertTopic(t.db, { id: 'topic_guard', name: { uz: 'Jinoyat' } });

    await t.db.insert(questions).values([
      {
        id: 'q_unseen_cert',
        topicId: topic.id,
        type: 'mcq',
        bank: 'cert_y1',
        text: { uz: 'Unseen cert question' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 1,
        explanation: { uz: 'Secret cert izoh' },
        isActive: true,
      },
      {
        id: 'q_seen_mid_quiz',
        topicId: topic.id,
        type: 'open',
        bank: 'cert_open',
        text: { uz: 'Mid-quiz open question' },
        acceptedAnswers: ['javob'],
        displayAnswer: { uz: 'Secret Javob' },
        explanation: { uz: 'Secret mid-quiz izoh' },
        isActive: true,
      },
      {
        id: 'q_solved_but_active',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Previously solved, now in active exam' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 3,
        explanation: { uz: 'Secret active exam izoh' },
        isActive: true,
      },
      {
        id: 'q_solved_safe',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Solved and not in active attempt' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 2,
        explanation: { uz: 'Visible izoh' },
        isActive: true,
      },
    ]);

    const t1 = new Date('2026-02-01T10:00:00.000Z');
    const t2 = new Date('2026-02-01T11:00:00.000Z');
    const t3 = new Date('2026-02-01T12:00:00.000Z');

    await t.db.insert(userQuestionState).values([
      { userId: user.id, questionId: 'q_seen_mid_quiz', seenAt: t1 },
      { userId: user.id, questionId: 'q_solved_but_active', seenAt: t1, solvedAt: t1, savedAt: t2 },
      { userId: user.id, questionId: 'q_solved_safe', seenAt: t1, solvedAt: t1, savedAt: t3 },
    ]);

    const activeAttempt = await insertAttempt(t.db, {
      userId: user.id,
      kind: 'exam',
      status: 'active',
      questionCount: 1,
    });
    await t.db.insert(attemptItems).values({
      attemptId: activeAttempt.id,
      position: 0,
      questionId: 'q_solved_but_active',
      optionOrder: [0, 1, 2, 3],
    });

    const cookie = await makeAccessCookie(user.id);
    const { app } = buildTestApp({ db: t.handle });

    const unseenRes = await request(app)
      .put('/api/me/notebook/saved/q_unseen_cert')
      .set('Cookie', cookie);
    expect(unseenRes.status).toBe(403);
    expect(errorBody(unseenRes).error.code).toBe('FORBIDDEN');

    const starSeenRes = await request(app)
      .put('/api/me/notebook/saved/q_seen_mid_quiz')
      .set('Cookie', cookie);
    expect(starSeenRes.status).toBe(200);

    const savedList = notebookResponseSchema.parse(
      (await request(app).get('/api/me/notebook?tab=saved').set('Cookie', cookie)).body,
    );
    expect(savedList.counts.saved).toBe(3);

    const midQuizItem = savedList.items.find((i) => i.questionId === 'q_seen_mid_quiz')!;
    expect(midQuizItem.correctIndex).toBeNull();
    expect(midQuizItem.displayAnswer).toBeNull();
    expect(midQuizItem.explanation).toBeNull();

    const activeAttemptItem = savedList.items.find((i) => i.questionId === 'q_solved_but_active')!;
    expect(activeAttemptItem.correctIndex).toBeNull();
    expect(activeAttemptItem.displayAnswer).toBeNull();
    expect(activeAttemptItem.explanation).toBeNull();

    const safeItem = savedList.items.find((i) => i.questionId === 'q_solved_safe')!;
    expect(safeItem.correctIndex).toBe(2);
    expect(safeItem.explanation).toEqual({ uz: 'Visible izoh' });

    const page1 = notebookResponseSchema.parse(
      (await request(app).get('/api/me/notebook?tab=saved&page=1&size=2').set('Cookie', cookie))
        .body,
    );
    expect(page1.page).toBe(1);
    expect(page1.size).toBe(2);
    expect(page1.items).toHaveLength(2);
    expect(page1.counts.saved).toBe(3);

    const page2 = notebookResponseSchema.parse(
      (await request(app).get('/api/me/notebook?tab=saved&page=2&size=2').set('Cookie', cookie))
        .body,
    );
    expect(page2.page).toBe(2);
    expect(page2.size).toBe(2);
    expect(page2.items).toHaveLength(1);

    await t.db
      .update(attempts)
      .set({ status: 'finished', finishedAt: new Date() })
      .where(eq(attempts.id, activeAttempt.id));

    const afterFinish = notebookResponseSchema.parse(
      (await request(app).get('/api/me/notebook?tab=saved').set('Cookie', cookie)).body,
    );
    const revealedItem = afterFinish.items.find((i) => i.questionId === 'q_solved_but_active')!;
    expect(revealedItem.correctIndex).toBe(3);
    expect(revealedItem.explanation).toEqual({ uz: 'Secret active exam izoh' });
  });
});
