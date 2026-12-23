import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { AttemptPolicy } from '../../core/attempts/policy.js';
import { signAccessToken, hashToken } from '../../core/auth/tokens.js';
import {
  CACHE_KEYS,
  CACHE_TTL,
  questionIdsCacheKey,
  questionTopicsCacheKey,
} from '../../core/cache/keys.js';
import {
  ACCESS_COOKIE_NAME,
  DEV_JWT_ACCESS_SECRET,
  GUEST_COOKIE_NAME,
} from '../../core/config/constants.js';
import { users } from '../../core/db/schema/accounts.js';
import {
  attempts,
  attemptItems,
  ledger,
  userQuestionState,
} from '../../core/db/schema/activity.js';
import { questions } from '../../core/db/schema/content.js';
import type { Question } from '../../core/db/schema/content.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { insertTopic, insertUser } from '../../../tests/helpers/db-fixtures.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import {
  activeAttemptResponseSchema,
  attemptViewSchema,
  examAnswerResponseSchema,
  practiceAnswerResponseSchema,
  toggleFlagResponseSchema,
} from './attempts.schema.js';
import type { AttemptView } from './attempts.schema.js';

const t = useTestDb();

async function makeAccessCookie(userId: string): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role: 'user' },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

function extractCookieValue(res: request.Response, name: string): string | undefined {
  const header = res.headers['set-cookie'] as unknown as string[] | undefined;
  if (!header) return undefined;
  const prefix = `${name}=`;
  const match = header.find((item) => item.startsWith(prefix));
  if (!match) return undefined;
  const value = match.slice(prefix.length).split(';')[0] ?? '';
  return value.length > 0 ? value : undefined;
}

async function seedTopicQuestions(
  topicId: string,
  count: number,
  options: {
    prefix?: string;
    bank?: Question['bank'];
    openCount?: number;
    isActive?: boolean;
  } = {},
): Promise<Question[]> {
  const prefix = options.prefix ?? topicId;
  const bank = options.bank ?? 'practice';
  const openCount = options.openCount ?? 0;
  const isActive = options.isActive ?? true;

  const rows = Array.from({ length: count }, (_, idx) => {
    const isOpen = idx >= count - openCount;
    const id = `${prefix}_q_${idx + 1}`;
    return isOpen
      ? {
          id,
          topicId,
          type: 'open' as const,
          bank,
          text: { uz: `Ochiq savol ${id}` },
          options: null,
          correctIndex: null,
          acceptedAnswers: ["O'zbekiston"],
          displayAnswer: { uz: "O'zbekiston" },
          explanation: { uz: `Izoh ${id}` },
          isActive,
        }
      : {
          id,
          topicId,
          type: 'mcq' as const,
          bank,
          text: { uz: `Test savoli ${id}` },
          options: [
            { uz: `Variant A (${id})` },
            { uz: `Variant B (${id})` },
            { uz: `Variant C (${id})` },
            { uz: `Variant D (${id})` },
          ],
          correctIndex: idx % 4,
          acceptedAnswers: null,
          displayAnswer: null,
          explanation: { uz: `Izoh ${id}` },
          isActive,
        };
  });

  return t.db.insert(questions).values(rows).returning();
}

describe('practice attempts engine (postgres)', () => {
  it('selects 25 topic questions unseen-first (60 seen of 72), never leaks keys, and marks seenAt', async () => {
    const topicA = await insertTopic(t.db, { id: 'konstitutsiya', sort: 1 });
    const topicB = await insertTopic(t.db, { id: 'mehnat', sort: 2 });
    const topicQuestions = await seedTopicQuestions(topicA.id, 72, { openCount: 6 });
    await seedTopicQuestions(topicA.id, 3, { prefix: 'inactive', isActive: false });
    await seedTopicQuestions(topicA.id, 3, { prefix: 'cert', bank: 'cert_y1' });
    await seedTopicQuestions(topicB.id, 5);

    const user = await insertUser(t.db);
    const seenIds = topicQuestions.slice(0, 60).map((q) => q.id);
    const unseenIds = new Set(topicQuestions.slice(60).map((q) => q.id));
    const oldSeenAt = new Date('2026-01-01T00:00:00Z');
    await t.db.insert(userQuestionState).values(
      seenIds.map((questionId) => ({
        userId: user.id,
        questionId,
        seenAt: oldSeenAt,
      })),
    );

    const cookie = await makeAccessCookie(user.id);
    const { app } = buildTestApp({ db: t.handle });

    const createRes = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'practice', topicId: topicA.id });

    expect(createRes.status).toBe(201);
    const attempt = attemptViewSchema.parse(createRes.body);
    expect(attempt.items).toHaveLength(25);
    expect(attempt.questionCount).toBe(25);
    expect(attempt.timerMinutes).toBe(30);
    expect(attempt.deadlineAt).not.toBeNull();

    const pickedIds = attempt.items.map((item) => item.questionId);
    expect(new Set(pickedIds).size).toBe(25);
    for (const id of unseenIds) {
      expect(pickedIds).toContain(id);
    }
    expect(attempt.items.every((item) => item.topicId === topicA.id)).toBe(true);
    expect(pickedIds.some((id) => id.startsWith('inactive') || id.startsWith('cert'))).toBe(false);

    for (const item of attempt.items) {
      expect(item).not.toHaveProperty('correctIndex');
      expect(item).not.toHaveProperty('acceptedAnswers');
      expect(item).not.toHaveProperty('displayAnswer');
      expect(item).not.toHaveProperty('explanation');
      expect(item).not.toHaveProperty('isCorrect');
    }

    const activeRes = await request(app).get('/api/attempts/active').set('Cookie', cookie);
    expect(activeRes.status).toBe(200);
    expect(activeAttemptResponseSchema.parse(activeRes.body).attempt?.id).toBe(attempt.id);

    const getRes = await request(app).get(`/api/attempts/${attempt.id}`).set('Cookie', cookie);
    expect(getRes.status).toBe(200);
    for (const item of attemptViewSchema.parse(getRes.body).items) {
      expect(item).not.toHaveProperty('correctIndex');
      expect(item).not.toHaveProperty('explanation');
      expect(item).not.toHaveProperty('displayAnswer');
    }

    const states = await t.db
      .select()
      .from(userQuestionState)
      .where(eq(userQuestionState.userId, user.id));
    expect(states).toHaveLength(72);
    expect(states.every((s) => s.seenAt !== null)).toBe(true);
    const preserved = states.find((s) => s.questionId === seenIds[0]);
    expect(preserved?.seenAt?.toISOString()).toBe(oldSeenAt.toISOString());
  });

  it('returns 404 for unknown topicId and expires prior active attempt on new start', async () => {
    const topic = await insertTopic(t.db, { id: 'oila' });
    await seedTopicQuestions(topic.id, 30);
    const user = await insertUser(t.db);
    const cookie = await makeAccessCookie(user.id);
    const { app } = buildTestApp({ db: t.handle });

    const missingTopic = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'practice', topicId: 'nonexistent' });
    expect(missingTopic.status).toBe(404);
    expect(errorBody(missingTopic).error.code).toBe('NOT_FOUND');

    const first = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'demo', timerMinutes: 0 });
    expect(first.status).toBe(201);
    const firstAttempt = attemptViewSchema.parse(first.body);
    expect(firstAttempt.items).toHaveLength(25);
    expect(firstAttempt.deadlineAt).toBeNull();
    expect(firstAttempt.timerMinutes).toBe(0);

    const second = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'practice', topicId: topic.id, timerMinutes: 15 });
    expect(second.status).toBe(201);
    const secondAttempt = attemptViewSchema.parse(second.body);
    expect(secondAttempt.id).not.toBe(firstAttempt.id);

    const [firstDb] = await t.db.select().from(attempts).where(eq(attempts.id, firstAttempt.id));
    expect(firstDb?.status).toBe('expired');

    const finishExpired = await request(app)
      .post(`/api/attempts/${firstAttempt.id}/finish`)
      .set('Cookie', cookie);
    expect(finishExpired.status).toBe(409);

    const active = await request(app).get('/api/attempts/active').set('Cookie', cookie);
    expect(activeAttemptResponseSchema.parse(active.body).attempt?.id).toBe(secondAttempt.id);
  });

  it('prevents two concurrent active attempts for the same user on double submit', async () => {
    const topic = await insertTopic(t.db, { id: 'fuqarolik' });
    await seedTopicQuestions(topic.id, 10);
    const user = await insertUser(t.db);
    const cookie = await makeAccessCookie(user.id);
    const { app } = buildTestApp({ db: t.handle });

    const [r1, r2] = await Promise.all([
      request(app).post('/api/attempts').set('Cookie', cookie).send({ kind: 'demo' }),
      request(app).post('/api/attempts').set('Cookie', cookie).send({ kind: 'demo' }),
    ]);

    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);

    const activeRows = await t.db
      .select()
      .from(attempts)
      .where(and(eq(attempts.userId, user.id), eq(attempts.status, 'active')));
    expect(activeRows).toHaveLength(1);
  });

  it('answers MCQ & open questions in practice mode, enforces 409 on 2nd answer, toggles flags, and resumes feedback', async () => {
    const topic = await insertTopic(t.db, { id: 'jinoyat' });
    const seeded = await seedTopicQuestions(topic.id, 5, { openCount: 2 });
    const user = await insertUser(t.db);
    const cookie = await makeAccessCookie(user.id);
    const { app } = buildTestApp({ db: t.handle });

    const createRes = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'demo' });
    const attempt = attemptViewSchema.parse(createRes.body);

    const dbItems = await t.db
      .select()
      .from(attemptItems)
      .where(eq(attemptItems.attemptId, attempt.id));
    const qMap = new Map(seeded.map((q) => [q.id, q]));

    const mcqItem = attempt.items.find((i) => i.type === 'mcq')!;
    const mcqDb = dbItems.find((i) => i.position === mcqItem.position)!;
    const mcqQ = qMap.get(mcqItem.questionId)!;
    const displayedCorrect = mcqDb.optionOrder!.indexOf(mcqQ.correctIndex!);

    const mcqAnsRes = await request(app)
      .post(`/api/attempts/${attempt.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: mcqItem.position, answer: { selectedIndex: displayedCorrect } });
    expect(mcqAnsRes.status).toBe(200);
    const parsedMcqAns = practiceAnswerResponseSchema.parse(mcqAnsRes.body);
    expect(parsedMcqAns.isCorrect).toBe(true);
    expect(parsedMcqAns.correctIndex).toBe(displayedCorrect);
    expect(parsedMcqAns.explanation).toEqual(mcqQ.explanation);

    const secondAnsRes = await request(app)
      .post(`/api/attempts/${attempt.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: mcqItem.position, answer: { selectedIndex: (displayedCorrect + 1) % 4 } });
    expect(secondAnsRes.status).toBe(409);
    expect(errorBody(secondAnsRes).error.code).toBe('CONFLICT');

    const openItem = attempt.items.find((i) => i.type === 'open')!;
    const [o1, o2] = await Promise.all([
      request(app)
        .post(`/api/attempts/${attempt.id}/answers`)
        .set('Cookie', cookie)
        .send({ position: openItem.position, answer: { text: 'ўзбекистон.' } }),
      request(app)
        .post(`/api/attempts/${attempt.id}/answers`)
        .set('Cookie', cookie)
        .send({ position: openItem.position, answer: { text: 'Oʻzbekiston ' } }),
    ]);
    expect([o1.status, o2.status].sort()).toEqual([200, 409]);

    const wrongShape = await request(app)
      .post(`/api/attempts/${attempt.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: openItem.position, answer: { selectedIndex: 0 } });
    expect(wrongShape.status).toBe(409);

    const unansweredMcq = attempt.items.find(
      (i) => i.type === 'mcq' && i.position !== mcqItem.position,
    )!;
    const mismatchRes = await request(app)
      .post(`/api/attempts/${attempt.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: unansweredMcq.position, answer: { text: 'wrong type' } });
    expect(mismatchRes.status).toBe(422);

    const outOfRange = await request(app)
      .post(`/api/attempts/${attempt.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 99, answer: { selectedIndex: 0 } });
    expect(outOfRange.status).toBe(404);

    const flag1 = await request(app)
      .post(`/api/attempts/${attempt.id}/flag`)
      .set('Cookie', cookie)
      .send({ position: unansweredMcq.position });
    expect(flag1.status).toBe(200);
    expect(toggleFlagResponseSchema.parse(flag1.body)).toEqual({
      position: unansweredMcq.position,
      flagged: true,
    });
    expect(flag1.body).not.toHaveProperty('correctIndex');

    const flag2 = await request(app)
      .post(`/api/attempts/${attempt.id}/flag`)
      .set('Cookie', cookie)
      .send({ position: unansweredMcq.position });
    expect(toggleFlagResponseSchema.parse(flag2.body)).toEqual({
      position: unansweredMcq.position,
      flagged: false,
    });

    const resumed = attemptViewSchema.parse(
      (await request(app).get(`/api/attempts/${attempt.id}`).set('Cookie', cookie)).body,
    );
    const resumedAnswered = resumed.items.find((i) => i.position === mcqItem.position)!;
    const resumedUnanswered = resumed.items.find((i) => i.position === unansweredMcq.position)!;
    expect(resumedAnswered.isCorrect).toBe(true);
    expect(resumedAnswered.correctIndex).toBe(displayedCorrect);
    expect(resumedAnswered.explanation).toEqual(mcqQ.explanation);
    expect(resumedUnanswered).not.toHaveProperty('correctIndex');
    expect(resumedUnanswered).not.toHaveProperty('explanation');
  });

  it('supports exam mode overwrite/clear without leaking keys before finish', async () => {
    const topic = await insertTopic(t.db, { id: 'sud_huquq' });
    const seeded = await seedTopicQuestions(topic.id, 3, { openCount: 1 });
    const examPolicy: AttemptPolicy = {
      kind: 'exam',
      mode: 'exam',
      gate() {
        return;
      },
      durationSeconds: () => 90 * 60,
      select: async (ctx) => {
        const rows = await ctx.tx.select().from(questions).where(eq(questions.topicId, topic.id));
        return rows.map((q) => ({
          questionId: q.id,
          optionOrder: q.type === 'mcq' ? [3, 2, 1, 0] : null,
        }));
      },
    };

    const user = await insertUser(t.db);
    const cookie = await makeAccessCookie(user.id);
    const { app } = buildTestApp({ db: t.handle, extraAttemptPolicies: [examPolicy] });

    const createRes = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'exam' });
    expect(createRes.status).toBe(201);
    const attempt = attemptViewSchema.parse(createRes.body);
    const mcqItem = attempt.items.find((i) => i.type === 'mcq')!;
    const q = seeded.find((item) => item.id === mcqItem.questionId)!;

    const dbItem = (
      await t.db.select().from(attemptItems).where(eq(attemptItems.attemptId, attempt.id))
    ).find((i) => i.position === mcqItem.position)!;
    const correctDisplayIdx = dbItem.optionOrder!.indexOf(q.correctIndex!);

    const save1 = await request(app)
      .post(`/api/attempts/${attempt.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: mcqItem.position, answer: { selectedIndex: (correctDisplayIdx + 1) % 4 } });
    expect(save1.status).toBe(200);
    expect(examAnswerResponseSchema.parse(save1.body)).toMatchObject({
      saved: true,
      position: mcqItem.position,
    });
    expect(save1.body).not.toHaveProperty('isCorrect');
    expect(save1.body).not.toHaveProperty('correctIndex');

    const save2 = await request(app)
      .post(`/api/attempts/${attempt.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: mcqItem.position, answer: { selectedIndex: correctDisplayIdx } });
    expect(save2.status).toBe(200);

    const openItem = attempt.items.find((i) => i.type === 'open')!;
    await request(app)
      .post(`/api/attempts/${attempt.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: openItem.position, answer: { text: "O'zbekiston" } });

    const clearOpen = await request(app)
      .post(`/api/attempts/${attempt.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: openItem.position, answer: null });
    expect(clearOpen.status).toBe(200);
    expect(examAnswerResponseSchema.parse(clearOpen.body).answeredAt).toBeNull();

    const midGet = attemptViewSchema.parse(
      (await request(app).get(`/api/attempts/${attempt.id}`).set('Cookie', cookie)).body,
    );
    for (const item of midGet.items) {
      expect(item).not.toHaveProperty('isCorrect');
      expect(item).not.toHaveProperty('correctIndex');
      expect(item).not.toHaveProperty('explanation');
    }

    const finishRes = await request(app)
      .post(`/api/attempts/${attempt.id}/finish`)
      .set('Cookie', cookie);
    expect(finishRes.status).toBe(200);
    const finished = attemptViewSchema.parse(finishRes.body);
    expect(finished.correctCount).toBe(1);
    expect(finished.percent).toBe(33);
    expect(finished.grade).toBe('not_ready');
    expect(finished.items.find((i) => i.position === mcqItem.position)?.isCorrect).toBe(true);
    expect(finished.items.find((i) => i.position === openItem.position)?.isCorrect).toBe(false);
  });

  it('enforces exact deadline +10s acceptance, +11s 409 with lazy finalization, and lazy finalize on GET', async () => {
    const topic = await insertTopic(t.db, { id: 'ekologiya' });
    const seeded = await seedTopicQuestions(topic.id, 4);
    const user = await insertUser(t.db);
    const cookie = await makeAccessCookie(user.id);

    let currentNow = new Date('2026-06-01T10:00:00.000Z');
    const { app } = buildTestApp({ db: t.handle, now: () => currentNow });

    const createRes = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'demo', timerMinutes: 15 });
    const attempt = attemptViewSchema.parse(createRes.body);
    const deadlineMs = new Date(attempt.deadlineAt!).getTime();

    const dbItems = await t.db
      .select()
      .from(attemptItems)
      .where(eq(attemptItems.attemptId, attempt.id));
    const qMap = new Map(seeded.map((q) => [q.id, q]));

    currentNow = new Date(deadlineMs + 10_000);
    const item0 = attempt.items[0]!;
    const q0 = qMap.get(item0.questionId)!;
    const d0 = dbItems.find((i) => i.position === 0)!;
    const atGrace = await request(app)
      .post(`/api/attempts/${attempt.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 0, answer: { selectedIndex: d0.optionOrder!.indexOf(q0.correctIndex!) } });
    expect(atGrace.status).toBe(200);

    currentNow = new Date(deadlineMs + 11_000);
    const pastGrace = await request(app)
      .post(`/api/attempts/${attempt.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 1, answer: { selectedIndex: 0 } });
    expect(pastGrace.status).toBe(409);
    expect(errorBody(pastGrace).error.code).toBe('CONFLICT');

    const [afterPastGrace] = await t.db.select().from(attempts).where(eq(attempts.id, attempt.id));
    expect(afterPastGrace?.status).toBe('finished');
    expect(afterPastGrace?.correctCount).toBe(1);
    expect(afterPastGrace?.percent).toBe(25);

    currentNow = new Date('2026-06-01T12:00:00.000Z');
    const create2 = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'demo', timerMinutes: 15 })
      ).body,
    );
    currentNow = new Date(new Date(create2.deadlineAt!).getTime() + 11_000);

    const activeAfterExpiry = await request(app).get('/api/attempts/active').set('Cookie', cookie);
    expect(activeAttemptResponseSchema.parse(activeAfterExpiry.body).attempt).toBeNull();

    const getAfterExpiry = attemptViewSchema.parse(
      (await request(app).get(`/api/attempts/${create2.id}`).set('Cookie', cookie)).body,
    );
    expect(getAfterExpiry.status).toBe('finished');
  });

  it('awards +80 for 20/25 with 6 new, +0 on repeat, handles double/concurrent finish and rollback', async () => {
    const topic = await insertTopic(t.db, { id: 'xalqaro' });
    const seeded = await seedTopicQuestions(topic.id, 25, { openCount: 5 });
    const user = await insertUser(t.db, { coins: 10, xp: 20 });
    const cookie = await makeAccessCookie(user.id);

    const alreadySolvedIds = seeded.slice(0, 14).map((q) => q.id);
    await t.db.insert(userQuestionState).values(
      alreadySolvedIds.map((questionId) => ({
        userId: user.id,
        questionId,
        seenAt: new Date('2026-01-01T00:00:00Z'),
        solvedAt: new Date('2026-01-01T00:00:00Z'),
      })),
    );

    const redisClient = new FakeRedisClient();
    redisClient.values.set(CACHE_KEYS.leaderboardTop10, '[]');
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const created = attemptViewSchema.parse(
      (await request(app).post('/api/attempts').set('Cookie', cookie).send({ kind: 'demo' })).body,
    );
    const dbItems = await t.db
      .select()
      .from(attemptItems)
      .where(eq(attemptItems.attemptId, created.id));
    const qMap = new Map(seeded.map((q) => [q.id, q]));
    const alreadySolvedSet = new Set(alreadySolvedIds);

    let newCorrectAnswered = 0;
    let existingCorrectAnswered = 0;
    for (const item of created.items) {
      const q = qMap.get(item.questionId)!;
      const dbItem = dbItems.find((d) => d.position === item.position)!;
      const isSolvedBefore = alreadySolvedSet.has(q.id);
      const shouldAnswerCorrectly =
        (isSolvedBefore && existingCorrectAnswered < 14) ||
        (!isSolvedBefore && newCorrectAnswered < 6);

      if (shouldAnswerCorrectly) {
        if (isSolvedBefore) existingCorrectAnswered += 1;
        else newCorrectAnswered += 1;
        const payload =
          q.type === 'mcq'
            ? { selectedIndex: dbItem.optionOrder!.indexOf(q.correctIndex!) }
            : { text: "o'zbekiston" };
        const res = await request(app)
          .post(`/api/attempts/${created.id}/answers`)
          .set('Cookie', cookie)
          .send({ position: item.position, answer: payload });
        expect(res.status).toBe(200);
      } else {
        const payload =
          q.type === 'mcq'
            ? { selectedIndex: (dbItem.optionOrder!.indexOf(q.correctIndex!) + 1) % 4 }
            : { text: 'wrong answer' };
        const res = await request(app)
          .post(`/api/attempts/${created.id}/answers`)
          .set('Cookie', cookie)
          .send({ position: item.position, answer: payload });
        expect(res.status).toBe(200);
      }
    }

    const [fin1, fin2] = await Promise.all([
      request(app).post(`/api/attempts/${created.id}/finish`).set('Cookie', cookie),
      request(app).post(`/api/attempts/${created.id}/finish`).set('Cookie', cookie),
    ]);
    expect(fin1.status).toBe(200);
    expect(fin2.status).toBe(200);

    const f1 = attemptViewSchema.parse(fin1.body);
    const f2 = attemptViewSchema.parse(fin2.body);
    expect(f1.correctCount).toBe(20);
    expect(f1.percent).toBe(80);
    expect(f1.grade).toBe('A');
    expect(f1.coinsAwarded).toBe(80);
    expect(f1.xpAwarded).toBe(80);
    expect(f1.topicBreakdown).toEqual([
      {
        topicId: topic.id,
        topicName: topic.name,
        correctCount: 20,
        totalCount: 25,
        percent: 80,
      },
    ]);
    expect(f2.coinsAwarded).toBe(80);
    expect(f2.xpAwarded).toBe(80);
    expect(redisClient.values.has(CACHE_KEYS.leaderboardTop10)).toBe(false);

    const fin3 = await request(app)
      .post(`/api/attempts/${created.id}/finish`)
      .set('Cookie', cookie);
    expect(fin3.status).toBe(200);

    const [updatedUser] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(updatedUser).toMatchObject({
      coins: 90,
      xp: 100,
      attemptsCount: 1,
      bestPercent: 80,
      bestGrade: 'A',
    });
    expect(await t.db.select().from(ledger).where(eq(ledger.userId, user.id))).toHaveLength(1);

    const repeatAttempt = attemptViewSchema.parse(
      (await request(app).post('/api/attempts').set('Cookie', cookie).send({ kind: 'demo' })).body,
    );
    const repeatItems = await t.db
      .select()
      .from(attemptItems)
      .where(eq(attemptItems.attemptId, repeatAttempt.id));
    for (const item of repeatAttempt.items) {
      const q = qMap.get(item.questionId)!;
      if (alreadySolvedSet.has(q.id)) {
        const dbItem = repeatItems.find((d) => d.position === item.position)!;
        const payload =
          q.type === 'mcq'
            ? { selectedIndex: dbItem.optionOrder!.indexOf(q.correctIndex!) }
            : { text: "O'zbekiston" };
        await request(app)
          .post(`/api/attempts/${repeatAttempt.id}/answers`)
          .set('Cookie', cookie)
          .send({ position: item.position, answer: payload });
      }
    }
    const repeatFin = attemptViewSchema.parse(
      (await request(app).post(`/api/attempts/${repeatAttempt.id}/finish`).set('Cookie', cookie))
        .body,
    );
    expect(repeatFin.coinsAwarded).toBe(0);
    expect(repeatFin.xpAwarded).toBe(0);
    expect(await t.db.select().from(ledger).where(eq(ledger.userId, user.id))).toHaveLength(1);
  });

  it('rolls back attempt finish cleanly when policy onFinish throws', async () => {
    const topic = await insertTopic(t.db, { id: 'nazariya' });
    await seedTopicQuestions(topic.id, 3);
    const user = await insertUser(t.db, { coins: 5, xp: 5 });
    const cookie = await makeAccessCookie(user.id);

    const failingPolicy: AttemptPolicy = {
      kind: 'course_s2',
      mode: 'practice',
      gate() {
        return;
      },
      durationSeconds: () => null,
      select: async (ctx) => {
        const rows = await ctx.tx.select().from(questions).where(eq(questions.topicId, topic.id));
        return rows.map((q) => ({ questionId: q.id, optionOrder: [0, 1, 2, 3] }));
      },
      onFinish() {
        return Promise.reject(new Error('boom in onFinish'));
      },
    };

    const { app } = buildTestApp({ db: t.handle, extraAttemptPolicies: [failingPolicy] });
    const created = attemptViewSchema.parse(
      (await request(app).post('/api/attempts').set('Cookie', cookie).send({ kind: 'course_s2' }))
        .body,
    );

    const finishRes = await request(app)
      .post(`/api/attempts/${created.id}/finish`)
      .set('Cookie', cookie);
    expect(finishRes.status).toBe(500);

    const [attemptAfter] = await t.db.select().from(attempts).where(eq(attempts.id, created.id));
    expect(attemptAfter?.status).toBe('active');
    expect(attemptAfter?.finishedAt).toBeNull();
    expect(await t.db.select().from(ledger)).toHaveLength(0);
    const [userAfter] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(userAfter).toMatchObject({ coins: 5, xp: 5, attemptsCount: 0 });
  });

  it('supports guest cookie play with no ledger/notebook rows and isolates ownership (401/403/404)', async () => {
    const topic = await insertTopic(t.db, { id: 'mamuriy' });
    const seeded = await seedTopicQuestions(topic.id, 4);
    const { app } = buildTestApp({ db: t.handle });

    const guestNotebook = await request(app)
      .post('/api/attempts')
      .send({ kind: 'notebook', source: 'wrong' });
    expect(guestNotebook.status).toBe(401);

    const guestCreate = await request(app).post('/api/attempts').send({ kind: 'demo' });
    expect(guestCreate.status).toBe(201);
    const guestCookieValue = extractCookieValue(guestCreate, GUEST_COOKIE_NAME);
    expect(guestCookieValue).toBeDefined();
    expect(guestCreate.headers['set-cookie']![0]).toContain('HttpOnly');
    expect(guestCreate.headers['set-cookie']![0]).toContain('SameSite=Lax');

    const guestAttempt = attemptViewSchema.parse(guestCreate.body);
    const [dbAttempt] = await t.db.select().from(attempts).where(eq(attempts.id, guestAttempt.id));
    expect(dbAttempt?.userId).toBeNull();
    expect(dbAttempt?.guestTokenHash).toBe(hashToken(guestCookieValue!));
    expect(dbAttempt?.guestTokenHash).not.toBe(guestCookieValue);

    const guestCookie = `${GUEST_COOKIE_NAME}=${guestCookieValue}`;
    const validMismatchedGuestCookie = `${GUEST_COOKIE_NAME}=${'A'.repeat(43)}`;
    const malformedGuestCookie = `${GUEST_COOKIE_NAME}=short-bad`;
    const userA = await insertUser(t.db);
    const userB = await insertUser(t.db);
    const cookieA = await makeAccessCookie(userA.id);
    const cookieB = await makeAccessCookie(userB.id);

    expect((await request(app).get(`/api/attempts/${guestAttempt.id}`)).status).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/attempts/${guestAttempt.id}`)
          .set('Cookie', validMismatchedGuestCookie)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/attempts/${guestAttempt.id}`)
          .set('Cookie', malformedGuestCookie)
      ).status,
    ).toBe(403);
    expect(
      (await request(app).get(`/api/attempts/${guestAttempt.id}`).set('Cookie', cookieA)).status,
    ).toBe(403);

    const malformedActive = await request(app)
      .get('/api/attempts/active')
      .set('Cookie', malformedGuestCookie);
    expect(malformedActive.status).toBe(200);
    expect(activeAttemptResponseSchema.parse(malformedActive.body).attempt).toBeNull();

    const malformedCreate = await request(app)
      .post('/api/attempts')
      .set('Cookie', `${GUEST_COOKIE_NAME}=not-valid!@#`)
      .send({ kind: 'demo' });
    expect(malformedCreate.status).toBe(201);
    const mintedCookie = extractCookieValue(malformedCreate, GUEST_COOKIE_NAME);
    expect(mintedCookie).toMatch(/^[A-Za-z0-9_-]{43,128}$/);

    const dbItems = await t.db
      .select()
      .from(attemptItems)
      .where(eq(attemptItems.attemptId, guestAttempt.id));
    const q0 = seeded.find((q) => q.id === guestAttempt.items[0]!.questionId)!;
    const d0 = dbItems.find((d) => d.position === 0)!;
    await request(app)
      .post(`/api/attempts/${guestAttempt.id}/answers`)
      .set('Cookie', guestCookie)
      .send({ position: 0, answer: { selectedIndex: d0.optionOrder!.indexOf(q0.correctIndex!) } });

    const guestFinish = attemptViewSchema.parse(
      (
        await request(app)
          .post(`/api/attempts/${guestAttempt.id}/finish`)
          .set('Cookie', guestCookie)
      ).body,
    );
    expect(guestFinish.correctCount).toBe(1);
    expect(guestFinish.coinsAwarded).toBe(0);
    expect(guestFinish.xpAwarded).toBe(0);
    expect(await t.db.select().from(ledger)).toHaveLength(0);
    expect(await t.db.select().from(userQuestionState)).toHaveLength(0);

    const userACreate = attemptViewSchema.parse(
      (await request(app).post('/api/attempts').set('Cookie', cookieA).send({ kind: 'demo' })).body,
    );

    expect((await request(app).get(`/api/attempts/${userACreate.id}`)).status).toBe(401);
    expect(
      (await request(app).get(`/api/attempts/${userACreate.id}`).set('Cookie', cookieB)).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post(`/api/attempts/${userACreate.id}/answers`)
          .set('Cookie', cookieB)
          .send({ position: 0, answer: { selectedIndex: 0 } })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post(`/api/attempts/${userACreate.id}/flag`)
          .set('Cookie', cookieB)
          .send({ position: 0 })
      ).status,
    ).toBe(403);
    expect(
      (await request(app).post(`/api/attempts/${userACreate.id}/finish`).set('Cookie', cookieB))
        .status,
    ).toBe(403);
    expect(
      (await request(app).get(`/api/attempts/${randomUUID()}`).set('Cookie', cookieA)).status,
    ).toBe(404);
  });

  it('handles notebook wrong/saved runs, removes only corrected wrong items, and supports retryOf', async () => {
    const topic = await insertTopic(t.db, { id: 'jinoyat_protsess' });
    const practiceQs = await seedTopicQuestions(topic.id, 3);
    const certQs = await seedTopicQuestions(topic.id, 1, { prefix: 'cert', bank: 'cert_y1' });
    const allQs = [...practiceQs, ...certQs];
    const qMap = new Map(allQs.map((q) => [q.id, q]));

    const user = await insertUser(t.db);
    const cookie = await makeAccessCookie(user.id);
    const otherUser = await insertUser(t.db);
    const otherCookie = await makeAccessCookie(otherUser.id);
    const { app } = buildTestApp({ db: t.handle });

    const emptyNotebook = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'notebook', source: 'wrong' });
    expect(emptyNotebook.status).toBe(422);

    const practiceCreate = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'practice', topicId: topic.id, timerMinutes: 15 })
      ).body,
    );
    await request(app).post(`/api/attempts/${practiceCreate.id}/finish`).set('Cookie', cookie);

    await t.db
      .insert(userQuestionState)
      .values({
        userId: user.id,
        questionId: certQs[0]!.id,
        wrongAt: new Date(),
        savedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [userQuestionState.userId, userQuestionState.questionId],
        set: { wrongAt: new Date(), savedAt: new Date() },
      });

    const wrongRun = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'notebook', source: 'wrong', timerMinutes: 45 })
      ).body,
    );
    expect(wrongRun.timerMinutes).toBe(0);
    expect(wrongRun.deadlineAt).toBeNull();
    expect(wrongRun.items).toHaveLength(4);

    const wrongDbItems = await t.db
      .select()
      .from(attemptItems)
      .where(eq(attemptItems.attemptId, wrongRun.id));
    const firstItem = wrongRun.items[0]!;
    const firstQ = qMap.get(firstItem.questionId)!;
    const firstDb = wrongDbItems.find((d) => d.position === firstItem.position)!;
    await request(app)
      .post(`/api/attempts/${wrongRun.id}/answers`)
      .set('Cookie', cookie)
      .send({
        position: firstItem.position,
        answer: { selectedIndex: firstDb.optionOrder!.indexOf(firstQ.correctIndex!) },
      });

    await request(app).post(`/api/attempts/${wrongRun.id}/finish`).set('Cookie', cookie);

    const statesAfter = await t.db
      .select()
      .from(userQuestionState)
      .where(eq(userQuestionState.userId, user.id));
    const clearedState = statesAfter.find((s) => s.questionId === firstItem.questionId);
    const remainingWrong = statesAfter.filter((s) => s.wrongAt !== null);
    expect(clearedState?.wrongAt).toBeNull();
    expect(remainingWrong).toHaveLength(3);

    const savedRun = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'notebook', source: 'saved' })
      ).body,
    );
    expect(savedRun.items.map((i) => i.questionId)).toEqual([certQs[0]!.id]);

    const retryForeign = await request(app)
      .post('/api/attempts')
      .set('Cookie', otherCookie)
      .send({ kind: 'practice', retryOf: practiceCreate.id });
    expect(retryForeign.status).toBe(403);

    const retryRes = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'practice', retryOf: practiceCreate.id });
    expect(retryRes.status).toBe(201);
    const retryAttempt: AttemptView = attemptViewSchema.parse(retryRes.body);
    expect(retryAttempt.retryOf).toBe(practiceCreate.id);
    expect(retryAttempt.topicId).toBe(topic.id);
    expect(retryAttempt.timerMinutes).toBe(15);
    expect(retryAttempt.items.map((i) => i.questionId)).toEqual(
      practiceCreate.items.map((i) => i.questionId),
    );
  });

  it('populates isSaved on attempt items for signed-in users and false for guests', async () => {
    const topic = await insertTopic(t.db, { id: 'istemolchi_im' });
    await seedTopicQuestions(topic.id, 3);
    const user = await insertUser(t.db);
    const cookie = await makeAccessCookie(user.id);
    const { app } = buildTestApp({ db: t.handle });

    const created = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'practice', topicId: topic.id })
      ).body,
    );
    expect(created.items.every((item) => item.isSaved === false)).toBe(true);

    const starredId = created.items[0]!.questionId;
    const starRes = await request(app)
      .put(`/api/me/notebook/saved/${starredId}`)
      .set('Cookie', cookie);
    expect(starRes.status).toBe(200);

    const resumed = attemptViewSchema.parse(
      (await request(app).get(`/api/attempts/${created.id}`).set('Cookie', cookie)).body,
    );
    expect(resumed.items.find((item) => item.questionId === starredId)?.isSaved).toBe(true);
    expect(resumed.items.find((item) => item.questionId !== starredId)?.isSaved).toBe(false);

    const active = activeAttemptResponseSchema.parse(
      (await request(app).get('/api/attempts/active').set('Cookie', cookie)).body,
    );
    expect(active.attempt?.items.find((item) => item.questionId === starredId)?.isSaved).toBe(true);

    const guestAttempt = attemptViewSchema.parse(
      (await request(app).post('/api/attempts').send({ kind: 'demo' })).body,
    );
    expect(guestAttempt.items.every((item) => item.isSaved === false)).toBe(true);
  });

  it('caches practice and demo question pools without answer keys in Redis and falls back when Redis fails', async () => {
    const topic = await insertTopic(t.db, { id: 'pool_cache_topic' });
    await seedTopicQuestions(topic.id, 3);
    const redisClient = new FakeRedisClient();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const practiceKey = questionIdsCacheKey(topic.id, 'practice');
    const demoKey = questionTopicsCacheKey('practice');

    const p1 = await request(app)
      .post('/api/attempts')
      .send({ kind: 'practice', topicId: topic.id });
    expect(p1.status).toBe(201);
    expect(redisClient.ttlExArgs.get(practiceKey)).toBe(CACHE_TTL.questionIds);
    const cachedPractice = JSON.parse(redisClient.values.get(practiceKey)!) as Record<
      string,
      unknown
    >[];
    expect(cachedPractice).toHaveLength(3);
    for (const entry of cachedPractice) {
      expect(Object.keys(entry).sort()).toEqual(['id', 'type']);
    }

    const d1 = await request(app).post('/api/attempts').send({ kind: 'demo' });
    expect(d1.status).toBe(201);
    expect(redisClient.ttlExArgs.get(demoKey)).toBe(CACHE_TTL.questionIds);
    const cachedDemo = JSON.parse(redisClient.values.get(demoKey)!) as Record<string, unknown>[];
    expect(cachedDemo).toHaveLength(3);
    for (const entry of cachedDemo) {
      expect(Object.keys(entry).sort()).toEqual(['id', 'topicId', 'type']);
    }

    redisClient.mode = 'fail';
    const fallback = await request(app)
      .post('/api/attempts')
      .send({ kind: 'practice', topicId: topic.id });
    expect(fallback.status).toBe(201);
    expect(attemptViewSchema.parse(fallback.body).items).toHaveLength(3);
  });
});
