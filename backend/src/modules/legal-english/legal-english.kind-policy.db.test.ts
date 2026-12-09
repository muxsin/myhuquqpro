import { asc, eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { insertTopic, insertUser } from '../../../tests/helpers/db-fixtures.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import { CACHE_KEYS, CACHE_TTL, questionIdsCacheKey } from '../../core/cache/keys.js';
import {
  ACCESS_COOKIE_NAME,
  DEV_JWT_ACCESS_SECRET,
  GUEST_COOKIE_NAME,
  LEGAL_EN_QUESTION_COUNT,
  LEGAL_EN_QUESTION_PREFIX,
  LEGAL_EN_TOPIC_ID,
} from '../../core/config/constants.js';
import { users } from '../../core/db/schema/accounts.js';
import { ledger, userQuestionState } from '../../core/db/schema/activity.js';
import { legalTerms, questions } from '../../core/db/schema/content.js';
import type { LegalTerm } from '../../core/db/schema/content.js';
import { attemptViewSchema, practiceAnswerResponseSchema } from '../practice/attempts.schema.js';
import type { AttemptView } from '../practice/attempts.schema.js';
import { topicsResponseSchema } from '../topics/topics.schema.js';
import { syncLegalEnglishQuestions } from './legal-english.questions.js';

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

function makeTerms(count: number): LegalTerm[] {
  return Array.from({ length: count }, (_, idx) => {
    const n = idx + 1;
    return {
      id: `term-${String(n).padStart(2, '0')}`,
      en: `Term ${n}`,
      translation: { uz: `Atama ${n}` },
      category: n % 2 === 0 ? 'Civil' : 'Criminal',
      example: n % 3 === 0 ? `Example for term ${n}.` : null,
      position: n,
    };
  });
}

async function seedLegalEnglishPool(count = 20): Promise<void> {
  await insertTopic(t.db, { id: LEGAL_EN_TOPIC_ID, sort: 12 });
  await t.db.insert(legalTerms).values(makeTerms(count));
  await syncLegalEnglishQuestions(t.db);
}

async function findExpectedOptionIndices(
  questionIds: readonly string[],
  items: AttemptView['items'],
): Promise<Map<number, number>> {
  const rows = await t.db
    .select({ id: questions.id, correctIndex: questions.correctIndex })
    .from(questions);
  const correctById = new Map(rows.map((row) => [row.id, row.correctIndex]));

  const result = new Map<number, number>();
  for (const item of items) {
    if (!questionIds.includes(item.questionId)) continue;
    const rawCorrect = correctById.get(item.questionId);
    expect(rawCorrect).toBeTypeOf('number');
    const [dbItemRow] = await t.db
      .select({ optionOrder: questions.options })
      .from(questions)
      .where(eq(questions.id, item.questionId));
    expect(dbItemRow?.optionOrder).toBeDefined();
    const expectedText = dbItemRow!.optionOrder![rawCorrect!]!.uz;
    const displayedIndex = item.options!.findIndex((opt) => opt.uz === expectedText);
    expect(displayedIndex).toBeGreaterThanOrEqual(0);
    result.set(item.position, displayedIndex);
  }
  return result;
}

describe('legal_en attempt policy (postgres)', () => {
  it('supports guest attempts without keys before answer, reveals on answer, and awards 0 coins/XP', async () => {
    await seedLegalEnglishPool(20);
    const { app } = buildTestApp({ db: t.handle });

    const createRes = await request(app).post('/api/attempts').send({
      kind: 'legal_en',
      topicId: 'konstitutsiya',
      source: 'wrong',
      timerMinutes: 30,
    });
    expect(createRes.status).toBe(201);
    const guestToken = extractCookieValue(createRes, GUEST_COOKIE_NAME);
    expect(guestToken).toBeDefined();

    const created = attemptViewSchema.parse(createRes.body);
    expect(created.kind).toBe('legal_en');
    expect(created.mode).toBe('practice');
    expect(created.topicId).toBeNull();
    expect(created.source).toBeNull();
    expect(created.timerMinutes).toBe(0);
    expect(created.deadlineAt).toBeNull();
    expect(created.questionCount).toBe(LEGAL_EN_QUESTION_COUNT);
    expect(created.items).toHaveLength(LEGAL_EN_QUESTION_COUNT);

    const pickedIds = created.items.map((item) => item.questionId);
    expect(new Set(pickedIds).size).toBe(LEGAL_EN_QUESTION_COUNT);
    for (const item of created.items) {
      expect(item.questionId.startsWith(LEGAL_EN_QUESTION_PREFIX)).toBe(true);
      expect(item.type).toBe('mcq');
      expect(item.options).toHaveLength(4);
      expect(item.answeredAt).toBeNull();
      expect(item.isCorrect).toBeUndefined();
      expect(item.correctIndex).toBeUndefined();
      expect(item.displayAnswer).toBeUndefined();
      expect(item.explanation).toBeUndefined();
    }

    const guestCookie = `${GUEST_COOKIE_NAME}=${guestToken}`;
    const getBeforeRes = await request(app)
      .get(`/api/attempts/${created.id}`)
      .set('Cookie', guestCookie);
    expect(getBeforeRes.status).toBe(200);
    const viewBefore = attemptViewSchema.parse(getBeforeRes.body);
    for (const item of viewBefore.items) {
      expect(item.correctIndex).toBeUndefined();
      expect(item.explanation).toBeUndefined();
    }

    const correctDisplayMap = await findExpectedOptionIndices(pickedIds, created.items);
    const pos0Correct = correctDisplayMap.get(0)!;
    const pos1Wrong = (correctDisplayMap.get(1)! + 1) % 4;

    const ans0Res = await request(app)
      .post(`/api/attempts/${created.id}/answers`)
      .set('Cookie', guestCookie)
      .send({ position: 0, answer: { selectedIndex: pos0Correct } });
    expect(ans0Res.status).toBe(200);
    const ans0 = practiceAnswerResponseSchema.parse(ans0Res.body);
    expect(ans0.isCorrect).toBe(true);
    expect(ans0.correctIndex).toBe(pos0Correct);
    expect(ans0.explanation?.uz).toContain('—');

    const doubleAnsRes = await request(app)
      .post(`/api/attempts/${created.id}/answers`)
      .set('Cookie', guestCookie)
      .send({ position: 0, answer: { selectedIndex: (pos0Correct + 1) % 4 } });
    expect(doubleAnsRes.status).toBe(409);

    const ans1Res = await request(app)
      .post(`/api/attempts/${created.id}/answers`)
      .set('Cookie', guestCookie)
      .send({ position: 1, answer: { selectedIndex: pos1Wrong } });
    expect(ans1Res.status).toBe(200);
    const ans1 = practiceAnswerResponseSchema.parse(ans1Res.body);
    expect(ans1.isCorrect).toBe(false);
    expect(ans1.correctIndex).toBe(correctDisplayMap.get(1)!);

    const getMidRes = await request(app)
      .get(`/api/attempts/${created.id}`)
      .set('Cookie', guestCookie);
    const midView = attemptViewSchema.parse(getMidRes.body);
    expect(midView.items[0]!.isCorrect).toBe(true);
    expect(midView.items[0]!.correctIndex).toBe(pos0Correct);
    expect(midView.items[1]!.isCorrect).toBe(false);
    expect(midView.items[2]!.correctIndex).toBeUndefined();
    expect(midView.items[2]!.explanation).toBeUndefined();

    const finishRes = await request(app)
      .post(`/api/attempts/${created.id}/finish`)
      .set('Cookie', guestCookie);
    expect(finishRes.status).toBe(200);
    const finished = attemptViewSchema.parse(finishRes.body);
    expect(finished.status).toBe('finished');
    expect(finished.correctCount).toBe(1);
    expect(finished.coinsAwarded).toBe(0);
    expect(finished.xpAwarded).toBe(0);
    for (const item of finished.items) {
      expect(item.correctIndex).toBe(correctDisplayMap.get(item.position)!);
      expect(item.explanation).not.toBeNull();
    }

    const replayFinishRes = await request(app)
      .post(`/api/attempts/${created.id}/finish`)
      .set('Cookie', guestCookie);
    expect(replayFinishRes.status).toBe(200);
    expect(await t.db.select().from(ledger)).toHaveLength(0);
  });

  it('picks unseen first, awards exact idempotent coins/XP on finish, and never mutates bestPercent or bestGrade', async () => {
    await seedLegalEnglishPool(20);
    const userWithBest = await insertUser(t.db, {
      email: 'le-best@example.uz',
      coins: 100,
      xp: 50,
      bestPercent: 40,
      bestGrade: 'C',
    });
    const userNullBest = await insertUser(t.db, {
      email: 'le-null@example.uz',
      coins: 0,
      xp: 0,
      bestPercent: null,
      bestGrade: null,
    });

    const preSeenIds = ['le_term-01', 'le_term-02', 'le_term-03', 'le_term-04', 'le_term-05'];
    await t.db.insert(userQuestionState).values(
      preSeenIds.map((questionId) => ({
        userId: userWithBest.id,
        questionId,
        seenAt: new Date(),
      })),
    );

    const redisClient = new FakeRedisClient();
    redisClient.values.set(CACHE_KEYS.leaderboardTop10, JSON.stringify({ entries: [] }));
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const cookie = await makeAccessCookie(userWithBest.id);
    const createRes = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'legal_en' });
    expect(createRes.status).toBe(201);
    const created = attemptViewSchema.parse(createRes.body);
    const pickedIds = created.items.map((item) => item.questionId);
    expect(pickedIds).toHaveLength(15);
    for (const seenId of preSeenIds) {
      expect(pickedIds).not.toContain(seenId);
    }

    const correctMap = await findExpectedOptionIndices(pickedIds, created.items);
    for (const item of created.items) {
      const res = await request(app)
        .post(`/api/attempts/${created.id}/answers`)
        .set('Cookie', cookie)
        .send({
          position: item.position,
          answer: { selectedIndex: correctMap.get(item.position)! },
        });
      expect(res.status).toBe(200);
    }

    const [finishA, finishB] = await Promise.all([
      request(app).post(`/api/attempts/${created.id}/finish`).set('Cookie', cookie),
      request(app).post(`/api/attempts/${created.id}/finish`).set('Cookie', cookie),
    ]);
    expect(finishA.status).toBe(200);
    expect(finishB.status).toBe(200);

    const viewA = attemptViewSchema.parse(finishA.body);
    const viewB = attemptViewSchema.parse(finishB.body);
    expect(viewA.percent).toBe(100);
    expect(viewA.grade).toBe('A+');
    expect(viewA.coinsAwarded).toBe(170);
    expect(viewA.xpAwarded).toBe(170);
    expect(viewB.coinsAwarded).toBe(170);
    expect(viewB.xpAwarded).toBe(170);

    expect(redisClient.values.has(CACHE_KEYS.leaderboardTop10)).toBe(false);

    const [updatedUser] = await t.db.select().from(users).where(eq(users.id, userWithBest.id));
    expect(updatedUser!.coins).toBe(270);
    expect(updatedUser!.xp).toBe(220);
    expect(updatedUser!.attemptsCount).toBe(1);
    expect(updatedUser!.bestPercent).toBe(40);
    expect(updatedUser!.bestGrade).toBe('C');

    const ledgerRows = await t.db.select().from(ledger).where(eq(ledger.userId, userWithBest.id));
    expect(ledgerRows).toHaveLength(1);
    expect(ledgerRows[0]!.coinsDelta).toBe(170);
    expect(ledgerRows[0]!.xpDelta).toBe(170);
    expect(ledgerRows[0]!.refId).toBe(created.id);

    const retryRes = await request(app).post('/api/attempts').set('Cookie', cookie).send({
      kind: 'legal_en',
      retryOf: created.id,
      topicId: 'konstitutsiya',
      source: 'saved',
    });
    expect(retryRes.status).toBe(201);
    const retryView = attemptViewSchema.parse(retryRes.body);
    expect(retryView.topicId).toBeNull();
    expect(retryView.source).toBeNull();
    expect(retryView.retryOf).toBe(created.id);

    const retryCorrectMap = await findExpectedOptionIndices(
      retryView.items.map((item) => item.questionId),
      retryView.items,
    );
    for (const item of retryView.items) {
      await request(app)
        .post(`/api/attempts/${retryView.id}/answers`)
        .set('Cookie', cookie)
        .send({
          position: item.position,
          answer: { selectedIndex: retryCorrectMap.get(item.position)! },
        });
    }
    const retryFinishRes = await request(app)
      .post(`/api/attempts/${retryView.id}/finish`)
      .set('Cookie', cookie);
    expect(retryFinishRes.status).toBe(200);
    const retryFinished = attemptViewSchema.parse(retryFinishRes.body);
    expect(retryFinished.coinsAwarded).toBe(0);
    expect(retryFinished.xpAwarded).toBe(0);
    expect(await t.db.select().from(ledger).where(eq(ledger.userId, userWithBest.id))).toHaveLength(
      1,
    );

    const nullCookie = await makeAccessCookie(userNullBest.id);
    const nullCreateRes = await request(app)
      .post('/api/attempts')
      .set('Cookie', nullCookie)
      .send({ kind: 'legal_en' });
    const nullCreated = attemptViewSchema.parse(nullCreateRes.body);
    const nullCorrectMap = await findExpectedOptionIndices(
      nullCreated.items.map((item) => item.questionId),
      nullCreated.items,
    );
    for (let i = 0; i < 4; i += 1) {
      await request(app)
        .post(`/api/attempts/${nullCreated.id}/answers`)
        .set('Cookie', nullCookie)
        .send({ position: i, answer: { selectedIndex: nullCorrectMap.get(i)! } });
    }
    const nullFinishRes = await request(app)
      .post(`/api/attempts/${nullCreated.id}/finish`)
      .set('Cookie', nullCookie);
    expect(nullFinishRes.status).toBe(200);
    const nullFinished = attemptViewSchema.parse(nullFinishRes.body);
    expect(nullFinished.coinsAwarded).toBe(40);
    expect(nullFinished.xpAwarded).toBe(40);

    const [updatedNullUser] = await t.db.select().from(users).where(eq(users.id, userNullBest.id));
    expect(updatedNullUser!.bestPercent).toBeNull();
    expect(updatedNullUser!.bestGrade).toBeNull();
  });

  it('returns 404 NOT_FOUND when no active non-deleted legal_en questions exist', async () => {
    const { app } = buildTestApp({ db: t.handle });

    const emptyRes = await request(app).post('/api/attempts').send({ kind: 'legal_en' });
    expect(emptyRes.status).toBe(404);
    expect(errorBody(emptyRes).error.code).toBe('NOT_FOUND');

    await seedLegalEnglishPool(6);
    await t.db.update(questions).set({ isActive: false }).where(eq(questions.bank, 'legal_en'));
    const inactiveRes = await request(app).post('/api/attempts').send({ kind: 'legal_en' });
    expect(inactiveRes.status).toBe(404);

    await t.db
      .update(questions)
      .set({ isActive: true, deletedAt: new Date() })
      .where(eq(questions.bank, 'legal_en'));
    const deletedRes = await request(app).post('/api/attempts').send({ kind: 'legal_en' });
    expect(deletedRes.status).toBe(404);
  });

  it('excludes bank=legal_en from demo, practice, course, and GET /api/topics practiceCount', async () => {
    await seedLegalEnglishPool(20);
    const user = await insertUser(t.db, { email: 'exclude-check@example.uz' });
    const cookie = await makeAccessCookie(user.id);
    const { app } = buildTestApp({ db: t.handle });

    const topicsBefore = await request(app).get('/api/topics');
    expect(topicsBefore.status).toBe(200);
    const topicsBodyBefore = topicsResponseSchema.parse(topicsBefore.body);
    const xalqaroBefore = topicsBodyBefore.topics.find((item) => item.id === LEGAL_EN_TOPIC_ID);
    expect(xalqaroBefore?.practiceCount).toBe(0);

    expect(
      (
        await request(app)
          .post('/api/attempts')
          .send({ kind: 'practice', topicId: LEGAL_EN_TOPIC_ID })
      ).status,
    ).toBe(404);
    expect((await request(app).post('/api/attempts').send({ kind: 'demo' })).status).toBe(404);

    const markReadRes = await request(app)
      .post(`/api/course/${LEGAL_EN_TOPIC_ID}/read`)
      .set('Cookie', cookie);
    expect(markReadRes.status).toBe(200);

    expect(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'course_s2', topicId: LEGAL_EN_TOPIC_ID })
      ).status,
    ).toBe(404);

    await t.db.insert(questions).values(
      Array.from({ length: 5 }, (_, idx) => ({
        id: `prac_xalqaro_${idx + 1}`,
        topicId: LEGAL_EN_TOPIC_ID,
        type: 'mcq' as const,
        bank: 'practice' as const,
        text: { uz: `Amaliyot savoli ${idx + 1}` },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
      })),
    );

    const topicsAfter = await request(app).get('/api/topics');
    expect(topicsAfter.status).toBe(200);
    const topicsBodyAfter = topicsResponseSchema.parse(topicsAfter.body);
    const xalqaroAfter = topicsBodyAfter.topics.find((item) => item.id === LEGAL_EN_TOPIC_ID);
    expect(xalqaroAfter?.practiceCount).toBe(5);

    const practiceRes = await request(app)
      .post('/api/attempts')
      .send({ kind: 'practice', topicId: LEGAL_EN_TOPIC_ID });
    expect(practiceRes.status).toBe(201);
    const practiceAttempt = attemptViewSchema.parse(practiceRes.body);
    expect(practiceAttempt.items.map((item) => item.questionId)).toHaveLength(5);
    expect(
      practiceAttempt.items.every((item) => !item.questionId.startsWith(LEGAL_EN_QUESTION_PREFIX)),
    ).toBe(true);

    const demoRes = await request(app).post('/api/attempts').send({ kind: 'demo' });
    expect(demoRes.status).toBe(201);
    const demoAttempt = attemptViewSchema.parse(demoRes.body);
    expect(
      demoAttempt.items.every((item) => !item.questionId.startsWith(LEGAL_EN_QUESTION_PREFIX)),
    ).toBe(true);

    const courseRes = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'course_s2', topicId: LEGAL_EN_TOPIC_ID });
    expect(courseRes.status).toBe(201);
    const courseAttempt = attemptViewSchema.parse(courseRes.body);
    expect(
      courseAttempt.items.every((item) => !item.questionId.startsWith(LEGAL_EN_QUESTION_PREFIX)),
    ).toBe(true);

    const storedLegalEn = await t.db
      .select({ id: questions.id })
      .from(questions)
      .where(eq(questions.bank, 'legal_en'))
      .orderBy(asc(questions.id));
    expect(storedLegalEn).toHaveLength(20);
  });

  it('caches legal_en question pool ({ id, type }[] only) in Redis and falls back when Redis fails', async () => {
    await seedLegalEnglishPool(18);
    const redisClient = new FakeRedisClient();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const first = await request(app).post('/api/attempts').send({ kind: 'legal_en' });
    expect(first.status).toBe(201);
    expect(attemptViewSchema.parse(first.body).items).toHaveLength(LEGAL_EN_QUESTION_COUNT);

    const lePoolKey = questionIdsCacheKey('all', 'legal_en');
    expect(redisClient.ttlExArgs.get(lePoolKey)).toBe(CACHE_TTL.questionIds);
    const cachedLe = JSON.parse(redisClient.values.get(lePoolKey)!) as Record<string, unknown>[];
    expect(cachedLe).toHaveLength(18);
    for (const entry of cachedLe) {
      expect(Object.keys(entry).sort()).toEqual(['id', 'type']);
    }

    redisClient.mode = 'fail';
    const fallback = await request(app).post('/api/attempts').send({ kind: 'legal_en' });
    expect(fallback.status).toBe(201);
    expect(attemptViewSchema.parse(fallback.body).items).toHaveLength(LEGAL_EN_QUESTION_COUNT);
  });
});
