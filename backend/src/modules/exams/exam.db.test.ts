import { eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { signAccessToken } from '../../core/auth/tokens.js';
import { CACHE_TTL } from '../../core/cache/keys.js';
import { ACCESS_COOKIE_NAME, DEV_JWT_ACCESS_SECRET } from '../../core/config/constants.js';
import type { Database } from '../../core/db/client.js';
import { users } from '../../core/db/schema/accounts.js';
import {
  attempts,
  attemptItems,
  ledger,
  userQuestionState,
} from '../../core/db/schema/activity.js';
import { questions, scenarioSets } from '../../core/db/schema/content.js';
import type { Question } from '../../core/db/schema/content.js';
import { insertTopic, insertUser } from '../../../tests/helpers/db-fixtures.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import {
  activeAttemptResponseSchema,
  attemptViewSchema,
  examAnswerResponseSchema,
  toggleFlagResponseSchema,
} from '../practice/attempts.schema.js';
import { examPoolCacheKeys } from './exam.repository.js';

const t = useTestDb();

async function makeAccessCookie(userId: string, role: 'user' | 'admin' = 'user'): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

function makeMcqRow(options: {
  id: string;
  topicId: string;
  bank: Question['bank'];
  scenarioSetId?: string | null;
  scenarioText?: { uz: string } | null;
  correctIndex?: number;
  isActive?: boolean;
  deletedAt?: Date | null;
}) {
  return {
    id: options.id,
    topicId: options.topicId,
    type: 'mcq' as const,
    bank: options.bank,
    scenarioSetId: options.scenarioSetId ?? null,
    scenarioText: options.scenarioText ?? null,
    text: { uz: `Savol ${options.id}` },
    options: [
      { uz: `A (${options.id})` },
      { uz: `B (${options.id})` },
      { uz: `C (${options.id})` },
      { uz: `D (${options.id})` },
    ],
    correctIndex: options.correctIndex ?? 1,
    acceptedAnswers: null,
    displayAnswer: null,
    explanation: { uz: `Izoh ${options.id}` },
    isActive: options.isActive ?? true,
    deletedAt: options.deletedAt ?? null,
  };
}

function makeOpenRow(options: {
  id: string;
  topicId: string;
  bank: Question['bank'];
  isActive?: boolean;
  deletedAt?: Date | null;
}) {
  return {
    id: options.id,
    topicId: options.topicId,
    type: 'open' as const,
    bank: options.bank,
    scenarioSetId: null,
    scenarioText: null,
    text: { uz: `Ochiq savol ${options.id}` },
    options: null,
    correctIndex: null,
    acceptedAnswers: ["O'zbekiston"],
    displayAnswer: { uz: "O'zbekiston" },
    explanation: { uz: `Izoh ${options.id}` },
    isActive: options.isActive ?? true,
    deletedAt: options.deletedAt ?? null,
  };
}

type SeededExamBank = {
  y1ActiveIds: string[];
  practiceOpenIds: string[];
  excludedY1Ids: string[];
  y2SetIds: string[];
  openActiveIds: string[];
  excludedOpenIds: string[];
  allById: Map<string, Question>;
};

async function seedExamBank(
  db: Database,
  counts: {
    practiceMcq?: number;
    practiceOpen?: number;
    certY1?: number;
    y2Sets?: number;
    certOpen?: number;
  } = {},
): Promise<SeededExamBank> {
  const topicA = await insertTopic(db, { id: 'konstitutsiya', sort: 1 });
  const topicB = await insertTopic(db, { id: 'mehnat', sort: 2 });

  const practiceMcqCount = counts.practiceMcq ?? 24;
  const practiceOpenCount = counts.practiceOpen ?? 6;
  const certY1Count = counts.certY1 ?? 20;
  const y2SetsCount = counts.y2Sets ?? 4;
  const certOpenCount = counts.certOpen ?? 15;

  const setRows = Array.from({ length: y2SetsCount }, (_, i) => ({
    id: `c_y2_${i + 1}`,
    topicId: i % 2 === 0 ? topicA.id : topicB.id,
  }));
  setRows.push({ id: 'c_y2_empty', topicId: topicA.id });
  await db.insert(scenarioSets).values(setRows);

  const rows: ReturnType<typeof makeMcqRow | typeof makeOpenRow>[] = [];
  const y1ActiveIds: string[] = [];
  const practiceOpenIds: string[] = [];
  const excludedY1Ids: string[] = [];
  const y2SetIds: string[] = [];
  const openActiveIds: string[] = [];
  const excludedOpenIds: string[] = [];

  for (let i = 1; i <= practiceMcqCount; i += 1) {
    const id = `p_mcq_${String(i).padStart(2, '0')}`;
    y1ActiveIds.push(id);
    rows.push(makeMcqRow({ id, topicId: i % 2 === 0 ? topicA.id : topicB.id, bank: 'practice' }));
  }
  for (let i = 1; i <= practiceOpenCount; i += 1) {
    const id = `p_open_${String(i).padStart(2, '0')}`;
    practiceOpenIds.push(id);
    rows.push(makeOpenRow({ id, topicId: topicA.id, bank: 'practice' }));
  }
  for (let i = 1; i <= certY1Count; i += 1) {
    const id = `c_y1_${String(i).padStart(2, '0')}`;
    y1ActiveIds.push(id);
    rows.push(makeMcqRow({ id, topicId: i % 2 === 0 ? topicB.id : topicA.id, bank: 'cert_y1' }));
  }

  rows.push(
    makeMcqRow({ id: 'y1_inactive', topicId: topicA.id, bank: 'cert_y1', isActive: false }),
    makeMcqRow({ id: 'y1_deleted', topicId: topicA.id, bank: 'practice', deletedAt: new Date() }),
  );
  excludedY1Ids.push('y1_inactive', 'y1_deleted');

  for (let s = 1; s <= y2SetsCount; s += 1) {
    const setId = `c_y2_${s}`;
    y2SetIds.push(setId);
    for (let q = 3; q >= 1; q -= 1) {
      rows.push(
        makeMcqRow({
          id: `${setId}_${q}`,
          topicId: s % 2 === 1 ? topicA.id : topicB.id,
          bank: 'cert_y2',
          scenarioSetId: setId,
          scenarioText: { uz: `Kazus matni ${setId}` },
        }),
      );
    }
  }
  rows.push(
    makeMcqRow({
      id: 'c_y2_empty_1',
      topicId: topicA.id,
      bank: 'cert_y2',
      scenarioSetId: 'c_y2_empty',
      scenarioText: { uz: 'Nofaol kazus' },
      isActive: false,
    }),
    makeMcqRow({
      id: 'c_y2_empty_2',
      topicId: topicA.id,
      bank: 'cert_y2',
      scenarioSetId: 'c_y2_empty',
      scenarioText: { uz: 'Ochirildi kazus' },
      deletedAt: new Date(),
    }),
  );

  for (let i = 1; i <= certOpenCount; i += 1) {
    const id = `c_o_${String(i).padStart(2, '0')}`;
    openActiveIds.push(id);
    rows.push(makeOpenRow({ id, topicId: i % 2 === 0 ? topicA.id : topicB.id, bank: 'cert_open' }));
  }
  rows.push(
    makeOpenRow({ id: 'c_o_inactive', topicId: topicA.id, bank: 'cert_open', isActive: false }),
    makeOpenRow({
      id: 'c_o_deleted',
      topicId: topicA.id,
      bank: 'cert_open',
      deletedAt: new Date(),
    }),
  );
  excludedOpenIds.push('c_o_inactive', 'c_o_deleted');

  const inserted = await db.insert(questions).values(rows).returning();
  return {
    y1ActiveIds,
    practiceOpenIds,
    excludedY1Ids,
    y2SetIds,
    openActiveIds,
    excludedOpenIds,
    allById: new Map(inserted.map((q) => [q.id, q])),
  };
}

describe('national exam module (postgres)', () => {
  it('enforces PRO gate (guest 401, non-PRO & expired PRO 403 PRO_REQUIRED, active PRO & admin 201)', async () => {
    await seedExamBank(t.db);
    const currentNow = new Date('2026-06-01T10:00:00.000Z');

    const freeUser = await insertUser(t.db, { email: 'free@example.uz', proUntil: null });
    const exactBoundaryUser = await insertUser(t.db, {
      email: 'boundary@example.uz',
      proUntil: currentNow,
    });
    const expiredProUser = await insertUser(t.db, {
      email: 'expired@example.uz',
      proUntil: new Date(currentNow.getTime() - 1_000),
    });
    const activeProUser = await insertUser(t.db, {
      email: 'pro@example.uz',
      proUntil: new Date(currentNow.getTime() + 7 * 86_400_000),
    });
    const adminUser = await insertUser(t.db, {
      email: 'admin@example.uz',
      role: 'admin',
      proUntil: null,
    });

    const { app } = buildTestApp({ db: t.handle, now: () => currentNow });

    const guestRes = await request(app).post('/api/attempts').send({ kind: 'exam' });
    expect(guestRes.status).toBe(401);
    expect(errorBody(guestRes).error.code).toBe('UNAUTHORIZED');

    for (const [user, role] of [
      [freeUser, 'user'],
      [exactBoundaryUser, 'user'],
      [expiredProUser, 'user'],
    ] as const) {
      const cookie = await makeAccessCookie(user.id, role);
      const res = await request(app)
        .post('/api/attempts')
        .set('Cookie', cookie)
        .send({ kind: 'exam' });
      expect(res.status).toBe(403);
      expect(errorBody(res).error.code).toBe('PRO_REQUIRED');
    }

    const proCookie = await makeAccessCookie(activeProUser.id);
    const proRes = await request(app)
      .post('/api/attempts')
      .set('Cookie', proCookie)
      .send({ kind: 'exam', timerMinutes: 15, topicId: 'nonexistent', source: 'wrong' });
    expect(proRes.status).toBe(201);
    const proAttempt = attemptViewSchema.parse(proRes.body);
    expect(proAttempt.kind).toBe('exam');
    expect(proAttempt.mode).toBe('exam');
    expect(proAttempt.topicId).toBeNull();
    expect(proAttempt.source).toBeNull();
    expect(proAttempt.timerMinutes).toBe(90);
    expect(
      new Date(proAttempt.deadlineAt!).getTime() - new Date(proAttempt.startedAt).getTime(),
    ).toBe(90 * 60 * 1000);

    const demoIgnoringTopic = await request(app)
      .post('/api/attempts')
      .set('Cookie', proCookie)
      .send({ kind: 'demo', topicId: 'nonexistent', source: 'wrong' });
    expect(demoIgnoringTopic.status).toBe(201);
    const demoAttempt = attemptViewSchema.parse(demoIgnoringTopic.body);
    expect(demoAttempt.topicId).toBeNull();
    expect(demoAttempt.source).toBeNull();

    const adminCookie = await makeAccessCookie(adminUser.id, 'admin');
    const adminRes = await request(app)
      .post('/api/attempts')
      .set('Cookie', adminCookie)
      .send({ kind: 'exam' });
    expect(adminRes.status).toBe(201);
    expect(attemptViewSchema.parse(adminRes.body).items).toHaveLength(45);
  });

  it('selects exact 45 items (0-31 Y1 MCQ, 32-34 one Y2 set ASC, 35-44 cert_open), unseen-first, cached in Redis with DB fallback', async () => {
    const bank = await seedExamBank(t.db);
    const currentNow = new Date('2026-06-01T10:00:00.000Z');
    const proUser = await insertUser(t.db, {
      proUntil: new Date(currentNow.getTime() + 86_400_000),
    });

    const seenY1 = bank.y1ActiveIds.slice(0, 34);
    const unseenY1 = new Set(bank.y1ActiveIds.slice(34));
    const seenY2Partial = ['c_y2_1_1', 'c_y2_2_2', 'c_y2_3_3'];
    const seenOpen = bank.openActiveIds.slice(0, 11);
    const unseenOpen = new Set(bank.openActiveIds.slice(11));

    await t.db.insert(userQuestionState).values(
      [...seenY1, ...seenY2Partial, ...seenOpen].map((questionId) => ({
        userId: proUser.id,
        questionId,
        seenAt: new Date('2026-01-01T00:00:00Z'),
      })),
    );

    const redisClient = new FakeRedisClient();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
      now: () => currentNow,
    });
    const cookie = await makeAccessCookie(proUser.id);

    const createRes = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'exam' });
    expect(createRes.status).toBe(201);
    const attempt = attemptViewSchema.parse(createRes.body);

    expect(attempt.items).toHaveLength(45);
    expect(attempt.questionCount).toBe(45);

    const pickedIds = attempt.items.map((i) => i.questionId);
    expect(new Set(pickedIds).size).toBe(45);

    const y1Items = attempt.items.slice(0, 32);
    const y2Items = attempt.items.slice(32, 35);
    const openItems = attempt.items.slice(35, 45);

    for (const item of y1Items) {
      const q = bank.allById.get(item.questionId)!;
      expect(item.section).toBe('y1');
      expect(item.type).toBe('mcq');
      expect(['practice', 'cert_y1']).toContain(q.bank);
      expect(bank.practiceOpenIds).not.toContain(item.questionId);
      expect(bank.excludedY1Ids).not.toContain(item.questionId);
    }
    for (const id of unseenY1) {
      expect(y1Items.map((i) => i.questionId)).toContain(id);
    }

    expect(y2Items.map((i) => i.questionId)).toEqual(['c_y2_4_1', 'c_y2_4_2', 'c_y2_4_3']);
    for (const item of y2Items) {
      const q = bank.allById.get(item.questionId)!;
      expect(item.section).toBe('y2');
      expect(item.type).toBe('mcq');
      expect(q.bank).toBe('cert_y2');
      expect(q.scenarioSetId).toBe('c_y2_4');
      expect(item.scenarioText).toEqual({ uz: 'Kazus matni c_y2_4' });
    }

    for (const item of openItems) {
      const q = bank.allById.get(item.questionId)!;
      expect(item.section).toBe('open');
      expect(item.type).toBe('open');
      expect(q.bank).toBe('cert_open');
      expect(bank.excludedOpenIds).not.toContain(item.questionId);
    }
    for (const id of unseenOpen) {
      expect(openItems.map((i) => i.questionId)).toContain(id);
    }

    for (const key of examPoolCacheKeys()) {
      expect(redisClient.values.has(key)).toBe(true);
      expect(redisClient.ttlExArgs.get(key)).toBe(CACHE_TTL.examPool);
    }

    redisClient.mode = 'fail';
    const fallbackRes = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'exam' });
    expect(fallbackRes.status).toBe(201);
    expect(attemptViewSchema.parse(fallbackRes.body).items).toHaveLength(45);
  });

  it('never leaks keys before finish, supports overwriting twice + null clear, and finishes idempotently with 1 ledger row', async () => {
    const bank = await seedExamBank(t.db);
    const currentNow = new Date('2026-06-01T10:00:00.000Z');
    const proUser = await insertUser(t.db, {
      proUntil: new Date(currentNow.getTime() + 86_400_000),
    });
    const cookie = await makeAccessCookie(proUser.id);
    const { app } = buildTestApp({ db: t.handle, now: () => currentNow });

    const created = attemptViewSchema.parse(
      (await request(app).post('/api/attempts').set('Cookie', cookie).send({ kind: 'exam' })).body,
    );

    const assertNoKeyLeaks = (items: typeof created.items) => {
      for (const item of items) {
        expect(item).not.toHaveProperty('isCorrect');
        expect(item).not.toHaveProperty('correctIndex');
        expect(item).not.toHaveProperty('displayAnswer');
        expect(item).not.toHaveProperty('explanation');
        expect(item).not.toHaveProperty('acceptedAnswers');
      }
    };
    assertNoKeyLeaks(created.items);

    const dbItems = await t.db
      .select()
      .from(attemptItems)
      .where(eq(attemptItems.attemptId, created.id));
    const mcqPos0 = created.items[0]!;
    const mcq0Db = dbItems.find((i) => i.position === 0)!;
    const mcq0Q = bank.allById.get(mcqPos0.questionId)!;
    const mcq0CorrectIdx = mcq0Db.optionOrder!.indexOf(mcq0Q.correctIndex!);
    const mcq0WrongIdx = (mcq0CorrectIdx + 1) % 4;

    const ans1 = await request(app)
      .post(`/api/attempts/${created.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 0, answer: { selectedIndex: mcq0WrongIdx } });
    expect(ans1.status).toBe(200);
    expect(examAnswerResponseSchema.parse(ans1.body)).toMatchObject({ saved: true, position: 0 });
    expect(ans1.body).not.toHaveProperty('isCorrect');
    expect(ans1.body).not.toHaveProperty('correctIndex');
    expect(ans1.body).not.toHaveProperty('explanation');

    const ans2 = await request(app)
      .post(`/api/attempts/${created.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 0, answer: { selectedIndex: mcq0CorrectIdx } });
    expect(ans2.status).toBe(200);

    const openClear = await request(app)
      .post(`/api/attempts/${created.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 35, answer: { text: "O'zbekiston" } });
    expect(openClear.status).toBe(200);

    const openOverwrite = await request(app)
      .post(`/api/attempts/${created.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 35, answer: { text: 'wrong text' } });
    expect(openOverwrite.status).toBe(200);

    const openNull = await request(app)
      .post(`/api/attempts/${created.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 35, answer: null });
    expect(openNull.status).toBe(200);
    expect(examAnswerResponseSchema.parse(openNull.body)).toEqual({
      saved: true,
      position: 35,
      answeredAt: null,
    });

    const openKeep = await request(app)
      .post(`/api/attempts/${created.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 36, answer: { text: 'ўзбекистон' } });
    expect(openKeep.status).toBe(200);

    const flagRes = await request(app)
      .post(`/api/attempts/${created.id}/flag`)
      .set('Cookie', cookie)
      .send({ position: 10 });
    expect(flagRes.status).toBe(200);
    expect(toggleFlagResponseSchema.parse(flagRes.body)).toEqual({ position: 10, flagged: true });
    expect(flagRes.body).not.toHaveProperty('correctIndex');

    const activeMid = activeAttemptResponseSchema.parse(
      (await request(app).get('/api/attempts/active').set('Cookie', cookie)).body,
    ).attempt!;
    assertNoKeyLeaks(activeMid.items);
    expect(activeMid.items[0]!.answer).toEqual({ selectedIndex: mcq0CorrectIdx });
    expect(activeMid.items[35]!.answer).toBeNull();
    expect(activeMid.items[35]!.answeredAt).toBeNull();
    expect(activeMid.items[36]!.answer).toEqual({ text: 'ўзбекистон' });
    expect(activeMid.items[10]!.flagged).toBe(true);

    const getMid = attemptViewSchema.parse(
      (await request(app).get(`/api/attempts/${created.id}`).set('Cookie', cookie)).body,
    );
    assertNoKeyLeaks(getMid.items);

    const [fin1, fin2] = await Promise.all([
      request(app).post(`/api/attempts/${created.id}/finish`).set('Cookie', cookie),
      request(app).post(`/api/attempts/${created.id}/finish`).set('Cookie', cookie),
    ]);
    const fin3 = await request(app)
      .post(`/api/attempts/${created.id}/finish`)
      .set('Cookie', cookie);

    expect(fin1.status).toBe(200);
    expect(fin2.status).toBe(200);
    expect(fin3.status).toBe(200);

    const parsedFin = attemptViewSchema.parse(fin1.body);
    expect(parsedFin.status).toBe('finished');
    expect(parsedFin.correctCount).toBe(2);
    expect(parsedFin.percent).toBe(4);
    expect(parsedFin.grade).toBe('not_ready');
    expect(parsedFin.coinsAwarded).toBe(20);
    expect(parsedFin.xpAwarded).toBe(20);
    expect(parsedFin.items[0]!.isCorrect).toBe(true);
    expect(parsedFin.items[0]!.correctIndex).toBe(mcq0CorrectIdx);
    expect(parsedFin.items[35]!.isCorrect).toBe(false);
    expect(parsedFin.items[36]!.isCorrect).toBe(true);
    expect(attemptViewSchema.parse(fin2.body).coinsAwarded).toBe(20);
    expect(attemptViewSchema.parse(fin3.body).coinsAwarded).toBe(20);

    expect(await t.db.select().from(ledger).where(eq(ledger.userId, proUser.id))).toHaveLength(1);
    const [updatedUser] = await t.db.select().from(users).where(eq(users.id, proUser.id));
    expect(updatedUser).toMatchObject({
      coins: 20,
      xp: 20,
      attemptsCount: 1,
      bestPercent: 4,
      bestGrade: 'not_ready',
    });
  });

  it('enforces 90m deadline (+10s accepted, +11s 409 and finalizes from saved answers)', async () => {
    const bank = await seedExamBank(t.db);
    let currentNow = new Date('2026-06-01T10:00:00.000Z');
    const proUser = await insertUser(t.db, {
      proUntil: new Date('2026-07-01T00:00:00.000Z'),
    });
    const cookie = await makeAccessCookie(proUser.id);
    const { app } = buildTestApp({ db: t.handle, now: () => currentNow });

    const created = attemptViewSchema.parse(
      (await request(app).post('/api/attempts').set('Cookie', cookie).send({ kind: 'exam' })).body,
    );
    const deadlineMs = new Date(created.deadlineAt!).getTime();
    expect(deadlineMs - new Date(created.startedAt).getTime()).toBe(90 * 60 * 1000);

    const dbItems = await t.db
      .select()
      .from(attemptItems)
      .where(eq(attemptItems.attemptId, created.id));
    const d0 = dbItems.find((i) => i.position === 0)!;
    const q0 = bank.allById.get(d0.questionId)!;

    currentNow = new Date(deadlineMs + 10_000);
    const atGrace = await request(app)
      .post(`/api/attempts/${created.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 0, answer: { selectedIndex: d0.optionOrder!.indexOf(q0.correctIndex!) } });
    expect(atGrace.status).toBe(200);

    currentNow = new Date(deadlineMs + 11_000);
    const pastGrace = await request(app)
      .post(`/api/attempts/${created.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 1, answer: { selectedIndex: 0 } });
    expect(pastGrace.status).toBe(409);
    expect(errorBody(pastGrace).error.code).toBe('CONFLICT');

    const [dbAttempt] = await t.db.select().from(attempts).where(eq(attempts.id, created.id));
    expect(dbAttempt?.status).toBe('finished');
    expect(dbAttempt?.correctCount).toBe(1);
    expect(dbAttempt?.percent).toBe(2);
    expect(dbAttempt?.grade).toBe('not_ready');
    expect(await t.db.select().from(ledger).where(eq(ledger.userId, proUser.id))).toHaveLength(1);
  });

  it('computes exact exam grade boundaries across 45 items (36->80 A, 40->89 A, 41->91 A+, 17->38 not_ready)', async () => {
    const bank = await seedExamBank(t.db);
    const cases = [
      { targetCorrect: 36, expectedPercent: 80, expectedGrade: 'A' },
      { targetCorrect: 40, expectedPercent: 89, expectedGrade: 'A' },
      { targetCorrect: 41, expectedPercent: 91, expectedGrade: 'A+' },
      { targetCorrect: 17, expectedPercent: 38, expectedGrade: 'not_ready' },
    ] as const;

    const currentNow = new Date('2026-06-01T10:00:00.000Z');
    const { app } = buildTestApp({ db: t.handle, now: () => currentNow });

    for (const c of cases) {
      const user = await insertUser(t.db, {
        proUntil: new Date(currentNow.getTime() + 86_400_000),
      });
      const cookie = await makeAccessCookie(user.id);
      const created = attemptViewSchema.parse(
        (await request(app).post('/api/attempts').set('Cookie', cookie).send({ kind: 'exam' }))
          .body,
      );
      const dbItems = await t.db
        .select()
        .from(attemptItems)
        .where(eq(attemptItems.attemptId, created.id));

      for (let pos = 0; pos < c.targetCorrect; pos += 1) {
        const item = created.items[pos]!;
        const q = bank.allById.get(item.questionId)!;
        const dbItem = dbItems.find((d) => d.position === pos)!;
        const payload =
          q.type === 'mcq'
            ? { selectedIndex: dbItem.optionOrder!.indexOf(q.correctIndex!) }
            : { text: "O'zbekiston" };

        const ansRes = await request(app)
          .post(`/api/attempts/${created.id}/answers`)
          .set('Cookie', cookie)
          .send({ position: pos, answer: payload });
        expect(ansRes.status).toBe(200);
      }

      const finRes = await request(app)
        .post(`/api/attempts/${created.id}/finish`)
        .set('Cookie', cookie);
      expect(finRes.status).toBe(200);
      const finished = attemptViewSchema.parse(finRes.body);
      expect(finished.correctCount).toBe(c.targetCorrect);
      expect(finished.percent).toBe(c.expectedPercent);
      expect(finished.grade).toBe(c.expectedGrade);
    }
  });

  it('supports retry (same 45 ids & order, new optionOrder, full 90m, 403 if PRO ended) and allows mid-exam PRO expiry', async () => {
    await seedExamBank(t.db);
    let currentNow = new Date('2026-06-01T10:00:00.000Z');
    const proUntil = new Date(currentNow.getTime() + 60 * 60 * 1000);
    const proUser = await insertUser(t.db, { proUntil });
    const cookie = await makeAccessCookie(proUser.id);
    const { app } = buildTestApp({ db: t.handle, now: () => currentNow });

    const exam1 = attemptViewSchema.parse(
      (await request(app).post('/api/attempts').set('Cookie', cookie).send({ kind: 'exam' })).body,
    );
    const exam1Orders = (
      await t.db.select().from(attemptItems).where(eq(attemptItems.attemptId, exam1.id))
    )
      .sort((a, b) => a.position - b.position)
      .map((i) => i.optionOrder);

    await request(app).post(`/api/attempts/${exam1.id}/finish`).set('Cookie', cookie);

    currentNow = new Date(currentNow.getTime() + 30 * 60 * 1000);
    const retryRes = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'exam', retryOf: exam1.id });
    expect(retryRes.status).toBe(201);
    const exam2 = attemptViewSchema.parse(retryRes.body);

    expect(exam2.retryOf).toBe(exam1.id);
    expect(exam2.timerMinutes).toBe(90);
    expect(new Date(exam2.deadlineAt!).getTime() - new Date(exam2.startedAt).getTime()).toBe(
      90 * 60 * 1000,
    );
    expect(exam2.items.map((i) => i.questionId)).toEqual(exam1.items.map((i) => i.questionId));

    const exam2Orders = (
      await t.db.select().from(attemptItems).where(eq(attemptItems.attemptId, exam2.id))
    )
      .sort((a, b) => a.position - b.position)
      .map((i) => i.optionOrder);
    expect(exam2Orders.slice(35)).toEqual(Array.from({ length: 10 }, () => null));
    expect(exam2Orders.slice(0, 35)).not.toEqual(exam1Orders.slice(0, 35));

    currentNow = new Date(proUntil.getTime() + 60_000);

    const midAns = await request(app)
      .post(`/api/attempts/${exam2.id}/answers`)
      .set('Cookie', cookie)
      .send({ position: 0, answer: { selectedIndex: 0 } });
    expect(midAns.status).toBe(200);

    const midFlag = await request(app)
      .post(`/api/attempts/${exam2.id}/flag`)
      .set('Cookie', cookie)
      .send({ position: 0 });
    expect(midFlag.status).toBe(200);

    const midActive = await request(app).get('/api/attempts/active').set('Cookie', cookie);
    expect(midActive.status).toBe(200);
    expect(activeAttemptResponseSchema.parse(midActive.body).attempt?.id).toBe(exam2.id);

    const retryWhileExpired = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'exam', retryOf: exam1.id });
    expect(retryWhileExpired.status).toBe(403);
    expect(errorBody(retryWhileExpired).error.code).toBe('PRO_REQUIRED');

    const [exam2StillActive] = await t.db.select().from(attempts).where(eq(attempts.id, exam2.id));
    expect(exam2StillActive?.status).toBe('active');

    const midFinish = await request(app)
      .post(`/api/attempts/${exam2.id}/finish`)
      .set('Cookie', cookie);
    expect(midFinish.status).toBe(200);
    expect(attemptViewSchema.parse(midFinish.body).status).toBe('finished');

    const retryAfterFinish = await request(app)
      .post('/api/attempts')
      .set('Cookie', cookie)
      .send({ kind: 'exam', retryOf: exam2.id });
    expect(retryAfterFinish.status).toBe(403);
    expect(errorBody(retryAfterFinish).error.code).toBe('PRO_REQUIRED');
  });
});
