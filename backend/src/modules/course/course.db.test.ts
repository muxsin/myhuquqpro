import { eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { insertTopic, insertUser } from '../../../tests/helpers/db-fixtures.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import { CACHE_TTL, courseLecturesCacheKey, questionIdsCacheKey } from '../../core/cache/keys.js';
import {
  ACCESS_COOKIE_NAME,
  CERTIFICATE_CODE_RE,
  COURSE_S3_MINUTES,
  DEV_JWT_ACCESS_SECRET,
} from '../../core/config/constants.js';
import type { Database } from '../../core/db/client.js';
import { users } from '../../core/db/schema/accounts.js';
import {
  attempts,
  attemptItems,
  certificates,
  courseProgress,
  ledger,
  userQuestionState,
} from '../../core/db/schema/activity.js';
import { lectures, questions } from '../../core/db/schema/content.js';
import type { Question } from '../../core/db/schema/content.js';
import {
  attemptViewSchema,
  examAnswerResponseSchema,
  practiceAnswerResponseSchema,
} from '../practice/attempts.schema.js';
import {
  courseListResponseSchema,
  courseWorkspaceResponseSchema,
  markCourseReadResponseSchema,
} from './course.schema.js';

const t = useTestDb();

async function makeAccessCookie(userId: string): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role: 'user' },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

async function seedTopicWithLecturesAndQuestions(
  db: Database,
  topicId = 'konstitutsiya',
  options: { mcqCount?: number; openCount?: number; sort?: number } = {},
) {
  const topic = await insertTopic(db, {
    id: topicId,
    sort: options.sort ?? 1,
    name: { uz: `Mavzu ${topicId}` },
    description: { uz: `Tavsif ${topicId}` },
  });

  const lectureRows = Array.from({ length: 6 }, (_, idx) => ({
    topicId: topic.id,
    position: 6 - idx,
    heading: { uz: `Sarlavha ${6 - idx}` },
    body: { uz: `Matn ${6 - idx}` },
  }));
  await db.insert(lectures).values(lectureRows);

  const mcqCount = options.mcqCount ?? 20;
  const openCount = options.openCount ?? 6;
  const questionRows: (typeof questions.$inferInsert)[] = [];

  for (let i = 1; i <= mcqCount; i += 1) {
    const bank = i <= Math.ceil(mcqCount / 2) ? ('practice' as const) : ('cert_y1' as const);
    questionRows.push({
      id: `${topicId}_mcq_${String(i).padStart(2, '0')}`,
      topicId: topic.id,
      type: 'mcq',
      bank,
      text: { uz: `Savol ${topicId} #${i}` },
      options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
      correctIndex: 1,
      explanation: { uz: `Izoh ${i}` },
      isActive: true,
    });
  }

  for (let i = 1; i <= openCount; i += 1) {
    questionRows.push({
      id: `${topicId}_open_${String(i).padStart(2, '0')}`,
      topicId: topic.id,
      type: 'open',
      bank: 'practice',
      text: { uz: `Ochiq ${topicId} #${i}` },
      acceptedAnswers: ["O'zbekiston"],
      displayAnswer: { uz: "O'zbekiston" },
      explanation: { uz: `Izoh open ${i}` },
      isActive: true,
    });
  }

  questionRows.push(
    {
      id: `${topicId}_inactive`,
      topicId: topic.id,
      type: 'mcq',
      bank: 'practice',
      text: { uz: 'Nofaol' },
      options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
      correctIndex: 0,
      isActive: false,
    },
    {
      id: `${topicId}_deleted`,
      topicId: topic.id,
      type: 'mcq',
      bank: 'cert_y1',
      text: { uz: 'Ochirildi' },
      options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
      correctIndex: 0,
      isActive: true,
      deletedAt: new Date(),
    },
    {
      id: `${topicId}_cert_open_excluded`,
      topicId: topic.id,
      type: 'open',
      bank: 'cert_open',
      text: { uz: 'Exam open' },
      acceptedAnswers: ['Ha'],
      displayAnswer: { uz: 'Ha' },
      isActive: true,
    },
  );

  const inserted = await db.insert(questions).values(questionRows).returning();
  const activePoolIds = inserted
    .filter(
      (q) =>
        q.topicId === topic.id &&
        (q.bank === 'practice' || q.bank === 'cert_y1') &&
        q.isActive &&
        q.deletedAt === null,
    )
    .map((q) => q.id);

  return {
    topic,
    activePoolIds,
    questionsById: new Map<string, Question>(inserted.map((q) => [q.id, q])),
  };
}

async function answerQuestions(
  app: ReturnType<typeof buildTestApp>['app'],
  cookie: string,
  attempt: ReturnType<typeof attemptViewSchema.parse>,
  questionsById: Map<string, Question>,
  correctCount: number,
  options: { alsoWrongRest?: boolean } = {},
) {
  const dbItems = await t.db
    .select()
    .from(attemptItems)
    .where(eq(attemptItems.attemptId, attempt.id));
  const byPos = new Map(dbItems.map((item) => [item.position, item]));

  for (let pos = 0; pos < attempt.items.length; pos += 1) {
    const item = attempt.items[pos]!;
    const dbItem = byPos.get(pos)!;
    const question = questionsById.get(item.questionId)!;

    if (pos < correctCount) {
      const answer =
        question.type === 'mcq'
          ? { selectedIndex: dbItem.optionOrder!.indexOf(question.correctIndex!) }
          : { text: "O'zbekiston" };
      const res = await request(app)
        .post(`/api/attempts/${attempt.id}/answers`)
        .set('Cookie', cookie)
        .send({ position: pos, answer });
      expect(res.status).toBe(200);
    } else if (options.alsoWrongRest) {
      const answer =
        question.type === 'mcq'
          ? { selectedIndex: (dbItem.optionOrder!.indexOf(question.correctIndex!) + 1) % 4 }
          : { text: 'wrong answer' };
      const res = await request(app)
        .post(`/api/attempts/${attempt.id}/answers`)
        .set('Cookie', cookie)
        .send({ position: pos, answer });
      expect(res.status).toBe(200);
    }
  }
}

describe('course module (postgres)', () => {
  it('returns ordered lectures, caches ONLY public { topic, lectures }, isolates per-user progress, and marks read idempotently', async () => {
    const { topic } = await seedTopicWithLecturesAndQuestions(t.db, 'konstitutsiya', { sort: 1 });
    await seedTopicWithLecturesAndQuestions(t.db, 'mehnat', { sort: 2 });

    const userA = await insertUser(t.db, { email: 'a@example.uz', name: 'User A' });
    const userB = await insertUser(t.db, { email: 'b@example.uz', name: 'User B' });
    const cookieA = await makeAccessCookie(userA.id);
    const cookieB = await makeAccessCookie(userB.id);

    const redisClient = new FakeRedisClient();
    let currentNow = new Date('2026-06-01T10:00:00.000Z');
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
      now: () => currentNow,
    });

    const missingRes = await request(app).get('/api/course/nonexistent_topic');
    expect(missingRes.status).toBe(404);
    expect(errorBody(missingRes).error.code).toBe('NOT_FOUND');

    const missingRead = await request(app)
      .post('/api/course/nonexistent_topic/read')
      .set('Cookie', cookieA);
    expect(missingRead.status).toBe(404);

    const guestList = await request(app).get('/api/course');
    expect(guestList.status).toBe(200);
    const parsedGuestList = courseListResponseSchema.parse(guestList.body);
    expect(parsedGuestList.topics.map((entry) => entry.id)).toEqual(['konstitutsiya', 'mehnat']);
    expect(parsedGuestList.topics[0]!.progress.readAt).toBeNull();

    const guestWs = await request(app).get(`/api/course/${topic.id}`);
    expect(guestWs.status).toBe(200);
    const parsedWs = courseWorkspaceResponseSchema.parse(guestWs.body);
    expect(parsedWs.lectures).toHaveLength(6);
    expect(parsedWs.lectures.map((l) => l.position)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(parsedWs.lectures[0]!.heading).toEqual({ uz: 'Sarlavha 1' });
    expect(parsedWs.lectures[0]!.body).toEqual({ uz: 'Matn 1' });
    expect(parsedWs.stages).toEqual({
      s1Read: false,
      s2Unlocked: false,
      s2Passed: false,
      s3Unlocked: false,
      s3Passed: false,
    });

    const cacheKey = courseLecturesCacheKey(topic.id);
    expect(redisClient.ttlExArgs.get(cacheKey)).toBe(CACHE_TTL.courseLectures);
    const cachedJson = JSON.parse(redisClient.values.get(cacheKey) ?? '{}') as Record<
      string,
      unknown
    >;
    expect(Object.keys(cachedJson).sort()).toEqual(['lectures', 'topic']);

    const guestRead = await request(app).post(`/api/course/${topic.id}/read`);
    expect(guestRead.status).toBe(401);

    const [read1, read2] = await Promise.all([
      request(app).post(`/api/course/${topic.id}/read`).set('Cookie', cookieA),
      request(app).post(`/api/course/${topic.id}/read`).set('Cookie', cookieA),
    ]);
    expect(read1.status).toBe(200);
    expect(read2.status).toBe(200);
    const firstReadAt = markCourseReadResponseSchema.parse(read1.body).progress.readAt;
    expect(firstReadAt).toBe(currentNow.toISOString());

    currentNow = new Date('2026-06-01T10:30:00.000Z');
    const readAgain = await request(app)
      .post(`/api/course/${topic.id}/read`)
      .set('Cookie', cookieA);
    expect(readAgain.status).toBe(200);
    expect(markCourseReadResponseSchema.parse(readAgain.body).progress.readAt).toBe(firstReadAt);

    expect(
      await t.db.select().from(courseProgress).where(eq(courseProgress.userId, userA.id)),
    ).toHaveLength(1);

    const userAWs = courseWorkspaceResponseSchema.parse(
      (await request(app).get(`/api/course/${topic.id}`).set('Cookie', cookieA)).body,
    );
    expect(userAWs.progress.readAt).toBe(firstReadAt);
    expect(userAWs.stages.s2Unlocked).toBe(true);

    const userBWs = courseWorkspaceResponseSchema.parse(
      (await request(app).get(`/api/course/${topic.id}`).set('Cookie', cookieB)).body,
    );
    expect(userBWs.progress.readAt).toBeNull();
    expect(userBWs.stages.s2Unlocked).toBe(false);

    const userBList = courseListResponseSchema.parse(
      (await request(app).get('/api/course').set('Cookie', cookieB)).body,
    );
    expect(userBList.topics[0]!.progress.readAt).toBeNull();
  });

  it('enforces stage gates, unseen-first pool, stage 2 15-item 80% boundary, stage 3 20-item 12m 90% boundary, and profile name check', async () => {
    const { topic, activePoolIds, questionsById } = await seedTopicWithLecturesAndQuestions(
      t.db,
      'konstitutsiya',
      { mcqCount: 16, openCount: 6 },
    );

    const emptyNameUser = await insertUser(t.db, { email: 'noname@example.uz', name: '  ' });
    const user = await insertUser(t.db, { email: 'learner@example.uz', name: 'Nodira Aliyeva' });
    const cookie = await makeAccessCookie(user.id);
    const emptyNameCookie = await makeAccessCookie(emptyNameUser.id);

    let currentNow = new Date('2026-06-01T10:00:00.000Z');
    const { app } = buildTestApp({ db: t.handle, now: () => currentNow });

    expect(
      (await request(app).post('/api/attempts').send({ kind: 'course_s2', topicId: topic.id }))
        .status,
    ).toBe(401);

    const s2BeforeRead = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'course_s2', topicId: topic.id });
    expect(s2BeforeRead.status).toBe(403);
    expect(errorBody(s2BeforeRead).error.code).toBe('STAGE_LOCKED');

    const s3BeforeRead = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'course_s3', topicId: topic.id });
    expect(s3BeforeRead.status).toBe(403);
    expect(errorBody(s3BeforeRead).error.code).toBe('STAGE_LOCKED');

    await request(app).post(`/api/course/${topic.id}/read`).set('Cookie', cookie);

    const seenFirst = activePoolIds.slice(0, 12);
    const unseenPool = new Set(activePoolIds.slice(12));
    await t.db.insert(userQuestionState).values(
      seenFirst.map((questionId) => ({
        userId: user.id,
        questionId,
        seenAt: new Date('2026-01-01T00:00:00Z'),
      })),
    );

    const s2FailCreate = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'course_s2', topicId: topic.id, timerMinutes: 30 });
    expect(s2FailCreate.status).toBe(201);
    const s2FailAttempt = attemptViewSchema.parse(s2FailCreate.body);
    expect(s2FailAttempt.kind).toBe('course_s2');
    expect(s2FailAttempt.mode).toBe('practice');
    expect(s2FailAttempt.items).toHaveLength(15);
    expect(s2FailAttempt.deadlineAt).toBeNull();
    expect(s2FailAttempt.timerMinutes).toBe(0);
    for (const unseenId of unseenPool) {
      expect(s2FailAttempt.items.map((i) => i.questionId)).toContain(unseenId);
    }

    const firstDbItem = (
      await t.db.select().from(attemptItems).where(eq(attemptItems.attemptId, s2FailAttempt.id))
    ).find((i) => i.position === 0)!;
    const firstQ = questionsById.get(firstDbItem.questionId)!;
    const firstPayload =
      firstQ.type === 'mcq'
        ? { selectedIndex: firstDbItem.optionOrder!.indexOf(firstQ.correctIndex!) }
        : { text: "O'zbekiston" };

    const feedbackRes = await request(app)
      .post(`/api/attempts/${s2FailAttempt.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 0, answer: firstPayload });
    expect(feedbackRes.status).toBe(200);
    expect(practiceAnswerResponseSchema.parse(feedbackRes.body).isCorrect).toBe(true);

    const secondClickSamePos = await request(app)
      .post(`/api/attempts/${s2FailAttempt.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 0, answer: firstPayload });
    expect(secondClickSamePos.status).toBe(409);

    for (let pos = 1; pos < 11; pos += 1) {
      const dbItem = (
        await t.db.select().from(attemptItems).where(eq(attemptItems.attemptId, s2FailAttempt.id))
      ).find((i) => i.position === pos)!;
      const q = questionsById.get(dbItem.questionId)!;
      const payload =
        q.type === 'mcq'
          ? { selectedIndex: dbItem.optionOrder!.indexOf(q.correctIndex!) }
          : { text: "O'zbekiston" };
      await request(app)
        .post(`/api/attempts/${s2FailAttempt.id}/answers`)
        .set('Cookie', cookie)
        .send({ position: pos, answer: payload });
    }

    const s2FailFin = attemptViewSchema.parse(
      (await request(app).post(`/api/attempts/${s2FailAttempt.id}/finish`).set('Cookie', cookie))
        .body,
    );
    expect(s2FailFin.percent).toBe(73);
    expect(s2FailFin.certificateCode).toBeUndefined();

    const s3While73 = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'course_s3', topicId: topic.id });
    expect(s3While73.status).toBe(403);
    expect(errorBody(s3While73).error.code).toBe('STAGE_LOCKED');

    await t.db.update(courseProgress).set({ s2Best: 79 }).where(eq(courseProgress.userId, user.id));
    const s3While79 = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'course_s3', topicId: topic.id });
    expect(s3While79.status).toBe(403);
    expect(errorBody(s3While79).error.code).toBe('STAGE_LOCKED');

    currentNow = new Date('2026-06-01T10:15:00.000Z');
    const s2PassAttempt = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'course_s2', topicId: topic.id })
      ).body,
    );
    await answerQuestions(app, cookie, s2PassAttempt, questionsById, 12);
    const s2PassFin = attemptViewSchema.parse(
      (await request(app).post(`/api/attempts/${s2PassAttempt.id}/finish`).set('Cookie', cookie))
        .body,
    );
    expect(s2PassFin.percent).toBe(80);
    expect(await t.db.select().from(certificates)).toHaveLength(0);

    const [progressAfterS2] = await t.db
      .select()
      .from(courseProgress)
      .where(eq(courseProgress.userId, user.id));
    expect(progressAfterS2?.s2Best).toBe(80);
    expect(progressAfterS2?.s2PassedAt).toEqual(currentNow);

    await t.db.insert(courseProgress).values({
      userId: emptyNameUser.id,
      topicId: topic.id,
      readAt: currentNow,
      s2Best: 80,
      s2PassedAt: currentNow,
    });
    const blockedEmptyName = await request(app)
      .post('/api/attempts')
      .set('Cookie', emptyNameCookie)
      .send({ kind: 'course_s3', topicId: topic.id });
    expect(blockedEmptyName.status).toBe(409);
    expect(errorBody(blockedEmptyName).error.code).toBe('PROFILE_NAME_REQUIRED');

    currentNow = new Date('2026-06-01T11:00:00.000Z');
    const s3FailAttempt = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'course_s3', topicId: topic.id, timerMinutes: 90 })
      ).body,
    );
    expect(s3FailAttempt.kind).toBe('course_s3');
    expect(s3FailAttempt.mode).toBe('exam');
    expect(s3FailAttempt.items).toHaveLength(20);
    expect(s3FailAttempt.timerMinutes).toBe(COURSE_S3_MINUTES);
    expect(
      new Date(s3FailAttempt.deadlineAt!).getTime() - new Date(s3FailAttempt.startedAt).getTime(),
    ).toBe(COURSE_S3_MINUTES * 60 * 1000);
    for (const item of s3FailAttempt.items) {
      expect(item).not.toHaveProperty('isCorrect');
      expect(item).not.toHaveProperty('correctIndex');
    }

    const initialPos0Answer =
      s3FailAttempt.items[0]!.type === 'mcq' ? { selectedIndex: 0 } : { text: 'draft' };
    const examAns = await request(app)
      .post(`/api/attempts/${s3FailAttempt.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 0, answer: initialPos0Answer });
    expect(examAns.status).toBe(200);
    expect(examAnswerResponseSchema.parse(examAns.body)).toMatchObject({
      saved: true,
      position: 0,
    });
    expect(examAns.body).not.toHaveProperty('isCorrect');

    await answerQuestions(app, cookie, s3FailAttempt, questionsById, 17);
    const s3FailFin = attemptViewSchema.parse(
      (await request(app).post(`/api/attempts/${s3FailAttempt.id}/finish`).set('Cookie', cookie))
        .body,
    );
    expect(s3FailFin.percent).toBe(85);
    expect(s3FailFin.certificateCode).toBeNull();
    expect(await t.db.select().from(certificates)).toHaveLength(0);

    currentNow = new Date('2026-06-01T12:00:00.000Z');
    const s3PassAttempt = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'course_s3', topicId: topic.id })
      ).body,
    );
    await answerQuestions(app, cookie, s3PassAttempt, questionsById, 18);

    const s3PassFin = attemptViewSchema.parse(
      (await request(app).post(`/api/attempts/${s3PassAttempt.id}/finish`).set('Cookie', cookie))
        .body,
    );
    expect(s3PassFin.percent).toBe(90);
    expect(s3PassFin.certificateCode).toMatch(CERTIFICATE_CODE_RE);

    const fetchedAttempt = attemptViewSchema.parse(
      (await request(app).get(`/api/attempts/${s3PassAttempt.id}`).set('Cookie', cookie)).body,
    );
    expect(fetchedAttempt.certificateCode).toBe(s3PassFin.certificateCode);

    const wsAfter = courseWorkspaceResponseSchema.parse(
      (await request(app).get(`/api/course/${topic.id}`).set('Cookie', cookie)).body,
    );
    expect(wsAfter.certificateCode).toBe(s3PassFin.certificateCode);
    expect(wsAfter.stages).toEqual({
      s1Read: true,
      s2Unlocked: true,
      s2Passed: true,
      s3Unlocked: true,
      s3Passed: true,
    });

    const listAfter = courseListResponseSchema.parse(
      (await request(app).get('/api/course').set('Cookie', cookie)).body,
    );
    expect(listAfter.topics[0]!.certificateCode).toBe(s3PassFin.certificateCode);

    const [userAfter] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(userAfter).toMatchObject({
      attemptsCount: 4,
      bestPercent: 90,
      bestGrade: 'A+',
    });
    const ledgerRows = await t.db.select().from(ledger).where(eq(ledger.userId, user.id));
    expect(ledgerRows.length).toBeGreaterThanOrEqual(1);
    expect(ledgerRows.reduce((sum, row) => sum + row.coinsDelta, 0)).toBe(userAfter?.coins);
  });

  it('enforces 12m deadline (+10s accepted, +11s 409 + lazy finalize), non-decreasing best scores, and retryOf keeping kind + topicId', async () => {
    const { topic, questionsById } = await seedTopicWithLecturesAndQuestions(t.db, 'fuqarolik', {
      mcqCount: 16,
      openCount: 6,
    });
    const user = await insertUser(t.db, { email: 'retry@example.uz', name: 'Jasur Karimov' });
    const cookie = await makeAccessCookie(user.id);

    let currentNow = new Date('2026-06-01T10:00:00.000Z');
    const { app } = buildTestApp({ db: t.handle, now: () => currentNow });

    await request(app).post(`/api/course/${topic.id}/read`).set('Cookie', cookie);

    const s2First = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'course_s2', topicId: topic.id })
      ).body,
    );
    await answerQuestions(app, cookie, s2First, questionsById, 13);
    const s2FirstFin = attemptViewSchema.parse(
      (await request(app).post(`/api/attempts/${s2First.id}/finish`).set('Cookie', cookie)).body,
    );
    expect(s2FirstFin.percent).toBe(87);
    const firstS2PassedAt = currentNow;

    currentNow = new Date('2026-06-01T10:20:00.000Z');
    const s2RetryWrongKind = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'practice', retryOf: s2First.id });
    expect(s2RetryWrongKind.status).toBe(422);

    const s2Retry = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'course_s2', retryOf: s2First.id, timerMinutes: 45 })
      ).body,
    );
    expect(s2Retry.kind).toBe('course_s2');
    expect(s2Retry.topicId).toBe(topic.id);
    expect(s2Retry.retryOf).toBe(s2First.id);
    expect(s2Retry.deadlineAt).toBeNull();
    expect(s2Retry.timerMinutes).toBe(0);
    expect(s2Retry.items.map((i) => i.questionId)).toEqual(s2First.items.map((i) => i.questionId));

    await answerQuestions(app, cookie, s2Retry, questionsById, 3, { alsoWrongRest: true });
    const s2RetryFin = attemptViewSchema.parse(
      (await request(app).post(`/api/attempts/${s2Retry.id}/finish`).set('Cookie', cookie)).body,
    );
    expect(s2RetryFin.percent).toBe(20);

    const [progAfterS2Retry] = await t.db
      .select()
      .from(courseProgress)
      .where(eq(courseProgress.userId, user.id));
    expect(progAfterS2Retry?.s2Best).toBe(87);
    expect(progAfterS2Retry?.s2PassedAt).toEqual(firstS2PassedAt);

    currentNow = new Date('2026-06-01T11:00:00.000Z');
    const s3Attempt = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'course_s3', topicId: topic.id })
      ).body,
    );
    const deadlineMs = new Date(s3Attempt.deadlineAt!).getTime();
    await answerQuestions(app, cookie, s3Attempt, questionsById, 17);

    currentNow = new Date(deadlineMs + 10_000);
    const db17 = (
      await t.db.select().from(attemptItems).where(eq(attemptItems.attemptId, s3Attempt.id))
    ).find((i) => i.position === 17)!;
    const q17 = questionsById.get(db17.questionId)!;
    const ans17 =
      q17.type === 'mcq'
        ? { selectedIndex: db17.optionOrder!.indexOf(q17.correctIndex!) }
        : { text: "O'zbekiston" };
    const atGrace = await request(app)
      .post(`/api/attempts/${s3Attempt.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 17, answer: ans17 });
    expect(atGrace.status).toBe(200);

    currentNow = new Date(deadlineMs + 11_000);
    const pastGrace = await request(app)
      .post(`/api/attempts/${s3Attempt.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 18, answer: { selectedIndex: 0 } });
    expect(pastGrace.status).toBe(409);
    expect(errorBody(pastGrace).error.code).toBe('CONFLICT');

    const [s3AttemptDb] = await t.db.select().from(attempts).where(eq(attempts.id, s3Attempt.id));
    expect(s3AttemptDb?.status).toBe('finished');
    expect(s3AttemptDb?.percent).toBe(90);

    const [certAfterAutoFinish] = await t.db
      .select()
      .from(certificates)
      .where(eq(certificates.userId, user.id));
    expect(certAfterAutoFinish?.publicCode).toMatch(CERTIFICATE_CODE_RE);

    currentNow = new Date('2026-06-01T12:00:00.000Z');
    const s3Retry = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'course_s3', retryOf: s3Attempt.id, timerMinutes: 90 })
      ).body,
    );
    expect(s3Retry.kind).toBe('course_s3');
    expect(s3Retry.topicId).toBe(topic.id);
    expect(s3Retry.retryOf).toBe(s3Attempt.id);
    expect(s3Retry.timerMinutes).toBe(COURSE_S3_MINUTES);
    expect(new Date(s3Retry.deadlineAt!).getTime() - new Date(s3Retry.startedAt).getTime()).toBe(
      COURSE_S3_MINUTES * 60 * 1000,
    );
    expect(s3Retry.items.map((i) => i.questionId)).toEqual(
      s3Attempt.items.map((i) => i.questionId),
    );

    await answerQuestions(app, cookie, s3Retry, questionsById, 2);
    const s3RetryFin = attemptViewSchema.parse(
      (await request(app).post(`/api/attempts/${s3Retry.id}/finish`).set('Cookie', cookie)).body,
    );
    expect(s3RetryFin.percent).toBe(10);

    const [progAfterS3Retry] = await t.db
      .select()
      .from(courseProgress)
      .where(eq(courseProgress.userId, user.id));
    expect(progAfterS3Retry?.s3Best).toBe(90);

    await t.db.update(users).set({ name: '   ' }).where(eq(users.id, user.id));
    const retryAfterEmptyName = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'course_s3', retryOf: s3Attempt.id });
    expect(retryAfterEmptyName.status).toBe(409);
    expect(errorBody(retryAfterEmptyName).error.code).toBe('PROFILE_NAME_REQUIRED');
  });

  it('caches course question pool ({ id, type }[] across practice + cert_y1) in Redis', async () => {
    const { topic, activePoolIds } = await seedTopicWithLecturesAndQuestions(
      t.db,
      'course_pool_cache',
      { mcqCount: 2, openCount: 1 },
    );
    const user = await insertUser(t.db, { name: 'Course Cache User' });
    const cookie = await makeAccessCookie(user.id);
    const redisClient = new FakeRedisClient();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    await request(app).post(`/api/course/${topic.id}/read`).set('Cookie', cookie);
    const res = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'course_s2', topicId: topic.id });
    expect(res.status).toBe(201);

    const poolKey = questionIdsCacheKey(topic.id, 'practice_cert_y1');
    expect(redisClient.ttlExArgs.get(poolKey)).toBe(CACHE_TTL.questionIds);
    const cachedPool = JSON.parse(redisClient.values.get(poolKey)!) as Record<string, unknown>[];
    expect(cachedPool.map((entry) => entry['id'])).toEqual(activePoolIds);
    for (const entry of cachedPool) {
      expect(Object.keys(entry).sort()).toEqual(['id', 'type']);
    }
  });
});
