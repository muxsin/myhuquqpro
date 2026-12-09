import { randomUUID } from 'node:crypto';
import { asc, eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { signAccessToken } from '../../core/auth/tokens.js';
import {
  ACCESS_COOKIE_NAME,
  DEV_JWT_ACCESS_SECRET,
  REWARD_BONUS,
  REWARD_PER_NEW,
} from '../../core/config/constants.js';
import { DUEL_LINK_TTL_DAYS, DUEL_QUESTION_COUNT } from '../../core/config/duels.js';
import type { Database } from '../../core/db/client.js';
import { users } from '../../core/db/schema/accounts.js';
import {
  attempts,
  attemptItems,
  duelParticipants,
  duels,
  ledger,
  userQuestionState,
} from '../../core/db/schema/activity.js';
import { questions } from '../../core/db/schema/content.js';
import { insertTopic, insertUser } from '../../../tests/helpers/db-fixtures.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import {
  activeAttemptResponseSchema,
  attemptViewSchema,
  examAnswerResponseSchema,
} from '../practice/attempts.schema.js';
import {
  createDuelResponseSchema,
  duelViewResponseSchema,
  joinDuelResponseSchema,
  myDuelsResponseSchema,
} from './duels.schema.js';

const t = useTestDb();

async function makeAccessCookie(userId: string, now?: Date): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role: 'user' },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15, ...(now ? { now } : {}) },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

async function seedDuelQuestionBank(db: Database): Promise<{
  practiceMcqIds: string[];
  excludedIds: string[];
}> {
  const topicA = await insertTopic(db, { id: 'konstitutsiya', sort: 1 });
  const topicB = await insertTopic(db, { id: 'mehnat', sort: 2 });

  const practiceMcqIds: string[] = [];
  const rows: (typeof questions.$inferInsert)[] = [];

  for (let i = 1; i <= 30; i += 1) {
    const id = `duel_mcq_${String(i).padStart(2, '0')}`;
    practiceMcqIds.push(id);
    rows.push({
      id,
      topicId: i % 2 === 0 ? topicA.id : topicB.id,
      type: 'mcq',
      bank: 'practice',
      text: { uz: `Duel MCQ ${i}` },
      options: [{ uz: 'Opt 0' }, { uz: 'Opt 1' }, { uz: 'Opt 2' }, { uz: 'Opt 3' }],
      correctIndex: 1,
      explanation: { uz: `Explanation ${i}` },
      isActive: true,
    });
  }

  const excludedRows: (typeof questions.$inferInsert)[] = [
    {
      id: 'excl_open',
      topicId: topicA.id,
      type: 'open',
      bank: 'practice',
      text: { uz: 'Open Q' },
      acceptedAnswers: ['ok'],
      displayAnswer: { uz: 'ok' },
      isActive: true,
    },
    {
      id: 'excl_inactive',
      topicId: topicA.id,
      type: 'mcq',
      bank: 'practice',
      text: { uz: 'Inactive MCQ' },
      options: [{ uz: '0' }, { uz: '1' }, { uz: '2' }, { uz: '3' }],
      correctIndex: 0,
      isActive: false,
    },
    {
      id: 'excl_deleted',
      topicId: topicA.id,
      type: 'mcq',
      bank: 'practice',
      text: { uz: 'Deleted MCQ' },
      options: [{ uz: '0' }, { uz: '1' }, { uz: '2' }, { uz: '3' }],
      correctIndex: 0,
      isActive: true,
      deletedAt: new Date('2026-01-01T00:00:00.000Z'),
    },
    {
      id: 'excl_cert_y1',
      topicId: topicA.id,
      type: 'mcq',
      bank: 'cert_y1',
      text: { uz: 'Cert Y1' },
      options: [{ uz: '0' }, { uz: '1' }, { uz: '2' }, { uz: '3' }],
      correctIndex: 0,
      isActive: true,
    },
    {
      id: 'excl_cert_y2',
      topicId: topicA.id,
      type: 'mcq',
      bank: 'cert_y2',
      text: { uz: 'Cert Y2' },
      options: [{ uz: '0' }, { uz: '1' }, { uz: '2' }, { uz: '3' }],
      correctIndex: 0,
      isActive: true,
    },
    {
      id: 'excl_cert_open',
      topicId: topicA.id,
      type: 'open',
      bank: 'cert_open',
      text: { uz: 'Cert Open' },
      acceptedAnswers: ['ok'],
      displayAnswer: { uz: 'ok' },
      isActive: true,
    },
    {
      id: 'excl_legal_en',
      topicId: topicB.id,
      type: 'mcq',
      bank: 'legal_en',
      text: { uz: 'Legal EN' },
      options: [{ uz: '0' }, { uz: '1' }, { uz: '2' }, { uz: '3' }],
      correctIndex: 0,
      isActive: true,
    },
  ];

  await db.insert(questions).values([...rows, ...excludedRows]);
  return {
    practiceMcqIds,
    excludedIds: excludedRows.map((r) => r.id),
  };
}

async function answerDuelAttempt(
  app: ReturnType<typeof buildTestApp>['app'],
  db: Database,
  cookie: string,
  attemptId: string,
  correctTargetCount: number,
): Promise<void> {
  const itemRows = await db
    .select({
      position: attemptItems.position,
      optionOrder: attemptItems.optionOrder,
      correctIndex: questions.correctIndex,
    })
    .from(attemptItems)
    .innerJoin(questions, eq(attemptItems.questionId, questions.id))
    .where(eq(attemptItems.attemptId, attemptId));

  for (const row of itemRows) {
    const order = row.optionOrder ?? [0, 1, 2, 3];
    const displayedCorrect = order.indexOf(row.correctIndex ?? 0);
    const shouldBeCorrect = row.position < correctTargetCount;
    const selectedIndex = shouldBeCorrect ? displayedCorrect : (displayedCorrect + 1) % 4;
    const ansRes = await request(app)
      .post(`/api/attempts/${attemptId}/answers`)
      .set('Cookie', cookie)
      .send({ position: row.position, answer: { selectedIndex } });
    expect(ansRes.status).toBe(200);
    const parsed = examAnswerResponseSchema.parse(ansRes.body);
    expect(parsed.saved).toBe(true);
    expect(ansRes.body).not.toHaveProperty('isCorrect');
    expect(ansRes.body).not.toHaveProperty('correctIndex');
    expect(ansRes.body).not.toHaveProperty('explanation');
  }
}

describe('link-mode duels (DB)', () => {
  it('picks 25 unseen-first practice MCQ questions, links attempt duel slug, and blocks /api/attempts duel creation or retry', async () => {
    const { practiceMcqIds, excludedIds } = await seedDuelQuestionBank(t.db);
    const creator = await insertUser(t.db, {
      email: 'creator-picker@example.uz',
      name: `   ${'K'.repeat(70)}   `,
    });
    const otherUser = await insertUser(t.db, {
      email: 'other-picker@example.uz',
      name: 'Other',
    });

    const seenIds = practiceMcqIds.slice(0, 10);
    await t.db.insert(userQuestionState).values(
      seenIds.map((questionId) => ({
        userId: creator.id,
        questionId,
        seenAt: new Date('2026-12-01T00:00:00.000Z'),
      })),
    );

    const now = new Date('2026-12-08T10:00:00.000Z');
    const { app } = buildTestApp({
      db: { ping: () => Promise.resolve(true), db: t.db },
      now: () => now,
    });
    const creatorCookie = await makeAccessCookie(creator.id);
    const otherCookie = await makeAccessCookie(otherUser.id);

    const createRes = await request(app)
      .post('/api/duels')
      .set('Cookie', creatorCookie)
      .send({ mode: 'link' });
    expect(createRes.status).toBe(201);
    const created = createDuelResponseSchema.parse(createRes.body);
    expect(created.slug).toHaveLength(10);

    const [duelRow] = await t.db.select().from(duels).where(eq(duels.slug, created.slug));
    expect(duelRow).toBeDefined();
    expect(duelRow!.questionIds).toHaveLength(DUEL_QUESTION_COUNT);
    expect(new Set(duelRow!.questionIds).size).toBe(DUEL_QUESTION_COUNT);
    expect(duelRow!.expiresAt.getTime()).toBe(now.getTime() + DUEL_LINK_TTL_DAYS * 86_400_000);

    for (const id of practiceMcqIds.slice(10)) {
      expect(duelRow!.questionIds).toContain(id);
    }
    for (const excluded of excludedIds) {
      expect(duelRow!.questionIds).not.toContain(excluded);
    }

    const attemptRes = await request(app)
      .get(`/api/attempts/${created.attemptId}`)
      .set('Cookie', creatorCookie);
    expect(attemptRes.status).toBe(200);
    const attemptView = attemptViewSchema.parse(attemptRes.body);
    expect(attemptView.kind).toBe('duel');
    expect(attemptView.mode).toBe('exam');
    expect(attemptView.deadlineAt).toBeNull();
    expect(attemptView.duel).toEqual({ slug: created.slug });
    expect(attemptView.items).toHaveLength(DUEL_QUESTION_COUNT);
    for (const item of attemptView.items) {
      expect(item.correctIndex).toBeUndefined();
      expect(item.explanation).toBeUndefined();
    }

    const forbiddenAttemptRes = await request(app)
      .get(`/api/attempts/${created.attemptId}`)
      .set('Cookie', otherCookie);
    expect(forbiddenAttemptRes.status).toBe(403);

    const directDuelAttempt = await request(app)
      .post('/api/attempts')
      .set('Cookie', creatorCookie)
      .send({ kind: 'duel' });
    expect(directDuelAttempt.status).toBe(422);

    const retryDuelAttempt = await request(app)
      .post('/api/attempts')
      .set('Cookie', creatorCookie)
      .send({ kind: 'practice', retryOf: created.attemptId });
    expect(retryDuelAttempt.status).toBe(422);

    const retryAsDuel = await request(app)
      .post('/api/attempts')
      .set('Cookie', creatorCookie)
      .send({ kind: 'duel', retryOf: created.attemptId });
    expect(retryAsDuel.status).toBe(422);

    const orphanDuelAttemptId = randomUUID();
    await t.db.insert(attempts).values({
      id: orphanDuelAttemptId,
      userId: creator.id,
      kind: 'duel',
      questionCount: 1,
    });
    const orphanRes = await request(app)
      .get(`/api/attempts/${orphanDuelAttemptId}`)
      .set('Cookie', creatorCookie);
    expect(orphanRes.status).toBe(200);
    expect(attemptViewSchema.parse(orphanRes.body).duel).toBeNull();
  });

  it('plays full duel lifecycle with tie-break settlement, identical items, rewards idempotency, and auto-settled creator view', async () => {
    await seedDuelQuestionBank(t.db);
    const creator = await insertUser(t.db, {
      email: 'p1-secret@example.uz',
      name: `  ${'<script>alert(1)</script>'.padEnd(65, 'x')}  `,
    });
    const opponent = await insertUser(t.db, {
      email: 'p2-secret@example.uz',
      name: '  Opponent Two  ',
    });
    const thirdUser = await insertUser(t.db, {
      email: 'p3@example.uz',
      name: 'Third User',
    });

    let now = new Date('2026-12-08T10:00:00.000Z');
    const { app } = buildTestApp({
      db: { ping: () => Promise.resolve(true), db: t.db },
      now: () => now,
    });
    const cCookie = await makeAccessCookie(creator.id);
    const oCookie = await makeAccessCookie(opponent.id);
    const tCookie = await makeAccessCookie(thirdUser.id);

    const createRes = await request(app)
      .post('/api/duels')
      .set('Cookie', cCookie)
      .send({ mode: 'link' });
    expect(createRes.status).toBe(201);
    const { slug, attemptId: rawCAttemptId } = createDuelResponseSchema.parse(createRes.body);
    expect(rawCAttemptId).not.toBeNull();
    const cAttemptId = rawCAttemptId!;

    const unfinishedView = duelViewResponseSchema.parse(
      (await request(app).get(`/api/duels/${slug}`).set('Cookie', oCookie)).body,
    );
    expect(unfinishedView.status).toBe('waiting');
    expect(unfinishedView.me).toBeNull();
    expect(unfinishedView.seats).toHaveLength(1);
    expect(unfinishedView.seats[0]).toMatchObject({
      seat: 1,
      finished: false,
      correctCount: null,
      durationMs: null,
      result: null,
    });
    expect(unfinishedView.seats[0]!.name).toHaveLength(60);
    expect(JSON.stringify(unfinishedView)).not.toContain('p1-secret@example.uz');
    expect(JSON.stringify(unfinishedView)).not.toContain('questionIds');
    expect(JSON.stringify(unfinishedView)).not.toContain('optionOrders');

    const creatorSelfJoin = await request(app)
      .post(`/api/duels/${slug}/join`)
      .set('Cookie', cCookie);
    expect(creatorSelfJoin.status).toBe(403);

    const joinBeforeFinish = await request(app)
      .post(`/api/duels/${slug}/join`)
      .set('Cookie', oCookie);
    expect(joinBeforeFinish.status).toBe(409);

    await answerDuelAttempt(app, t.db, cCookie, cAttemptId, 20);
    now = new Date(now.getTime() + 300_000);
    const cFinishRes = await request(app)
      .post(`/api/attempts/${cAttemptId}/finish`)
      .set('Cookie', cCookie);
    expect(cFinishRes.status).toBe(200);
    const cFinishedView = attemptViewSchema.parse(cFinishRes.body);
    expect(cFinishedView.correctCount).toBe(20);
    expect(cFinishedView.duel).toEqual({ slug });
    const expectedReward = 20 * REWARD_PER_NEW + REWARD_BONUS;
    expect(cFinishedView.coinsAwarded).toBe(expectedReward);
    expect(cFinishedView.xpAwarded).toBe(expectedReward);

    const cReplayFinish = await request(app)
      .post(`/api/attempts/${cAttemptId}/finish`)
      .set('Cookie', cCookie);
    expect(cReplayFinish.status).toBe(200);
    const [creatorAfterReplay] = await t.db.select().from(users).where(eq(users.id, creator.id));
    expect(creatorAfterReplay!.coins).toBe(expectedReward);
    expect(creatorAfterReplay!.xp).toBe(expectedReward);
    expect(creatorAfterReplay!.bestPercent).toBeNull();
    expect(creatorAfterReplay!.bestGrade).toBeNull();
    const creatorLedgerRows = await t.db.select().from(ledger).where(eq(ledger.userId, creator.id));
    expect(creatorLedgerRows).toHaveLength(1);

    const readyView = duelViewResponseSchema.parse(
      (await request(app).get(`/api/duels/${slug}`).set('Cookie', oCookie)).body,
    );
    expect(readyView.seats[0]).toMatchObject({
      seat: 1,
      finished: true,
      correctCount: 20,
      durationMs: 300_000,
      result: null,
    });

    const joinRes = await request(app).post(`/api/duels/${slug}/join`).set('Cookie', oCookie);
    expect(joinRes.status).toBe(200);
    const joined = joinDuelResponseSchema.parse(joinRes.body);
    expect(joined.slug).toBe(slug);
    expect(joined.attemptId).not.toBeNull();
    expect(joined.attemptId).not.toBe(cAttemptId);

    const repeatJoinRes = await request(app).post(`/api/duels/${slug}/join`).set('Cookie', oCookie);
    expect(repeatJoinRes.status).toBe(200);
    expect(joinDuelResponseSchema.parse(repeatJoinRes.body)).toEqual(joined);

    const thirdJoinRes = await request(app).post(`/api/duels/${slug}/join`).set('Cookie', tCookie);
    expect(thirdJoinRes.status).toBe(409);

    const cAttemptItems = await t.db
      .select()
      .from(attemptItems)
      .where(eq(attemptItems.attemptId, cAttemptId))
      .orderBy(asc(attemptItems.position));
    const oAttemptItems = await t.db
      .select()
      .from(attemptItems)
      .where(eq(attemptItems.attemptId, joined.attemptId!))
      .orderBy(asc(attemptItems.position));
    expect(
      oAttemptItems.map((i) => ({ p: i.position, q: i.questionId, o: i.optionOrder })),
    ).toEqual(cAttemptItems.map((i) => ({ p: i.position, q: i.questionId, o: i.optionOrder })));

    await answerDuelAttempt(app, t.db, oCookie, joined.attemptId!, 20);
    now = new Date(now.getTime() + 280_000);
    const oFinishRes = await request(app)
      .post(`/api/attempts/${joined.attemptId}/finish`)
      .set('Cookie', oCookie);
    expect(oFinishRes.status).toBe(200);
    expect(attemptViewSchema.parse(oFinishRes.body).duel).toEqual({ slug });

    const creatorFinalView = duelViewResponseSchema.parse(
      (await request(app).get(`/api/duels/${slug}`).set('Cookie', cCookie)).body,
    );
    expect(creatorFinalView.status).toBe('finished');
    expect(creatorFinalView.finishedAt).toBe(now.toISOString());
    expect(creatorFinalView.me).toEqual({ seat: 1, attemptId: cAttemptId });
    expect(creatorFinalView.seats).toEqual([
      {
        seat: 1,
        name: creatorFinalView.seats[0]!.name,
        finished: true,
        correctCount: 20,
        durationMs: 300_000,
        result: 'lose',
      },
      {
        seat: 2,
        name: 'Opponent Two',
        finished: true,
        correctCount: 20,
        durationMs: 280_000,
        result: 'win',
      },
    ]);

    const myDuelsCreator = myDuelsResponseSchema.parse(
      (await request(app).get('/api/me/duels').set('Cookie', cCookie)).body,
    );
    expect(myDuelsCreator.total).toBe(1);
    expect(myDuelsCreator.items[0]).toMatchObject({
      slug,
      status: 'finished',
      mySeat: 1,
      myAttemptId: cAttemptId,
      myCorrectCount: 20,
      myDurationMs: 300_000,
      opponentName: 'Opponent Two',
      opponentCorrectCount: 20,
      opponentDurationMs: 280_000,
      result: 'lose',
    });
    expect(JSON.stringify(myDuelsCreator)).not.toContain('p2-secret@example.uz');
  });

  it('settles equal score and equal duration as draw with null winnerId', async () => {
    await seedDuelQuestionBank(t.db);
    const p1 = await insertUser(t.db, { email: 'draw1@example.uz', name: 'Draw 1' });
    const p2 = await insertUser(t.db, { email: 'draw2@example.uz', name: 'Draw 2' });
    let now = new Date('2026-12-08T12:00:00.000Z');
    const { app } = buildTestApp({
      db: { ping: () => Promise.resolve(true), db: t.db },
      now: () => now,
    });
    const c1 = await makeAccessCookie(p1.id);
    const c2 = await makeAccessCookie(p2.id);

    const created = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', c1).send({ mode: 'link' })).body,
    );
    await answerDuelAttempt(app, t.db, c1, created.attemptId!, 15);
    now = new Date(now.getTime() + 120_000);
    await request(app).post(`/api/attempts/${created.attemptId}/finish`).set('Cookie', c1);

    const joined = joinDuelResponseSchema.parse(
      (await request(app).post(`/api/duels/${created.slug}/join`).set('Cookie', c2)).body,
    );
    await answerDuelAttempt(app, t.db, c2, joined.attemptId!, 15);
    now = new Date(now.getTime() + 120_000);
    await request(app).post(`/api/attempts/${joined.attemptId}/finish`).set('Cookie', c2);

    const [duelRow] = await t.db.select().from(duels).where(eq(duels.slug, created.slug));
    expect(duelRow!.status).toBe('finished');
    expect(duelRow!.winnerId).toBeNull();
    const view = duelViewResponseSchema.parse(
      (await request(app).get(`/api/duels/${created.slug}`).set('Cookie', c1)).body,
    );
    expect(view.seats[0]!.result).toBe('draw');
    expect(view.seats[1]!.result).toBe('draw');
  });

  it('enforces exact expiry boundaries (-1 s succeeds, +1 s returns 410 and commits expired outside throw)', async () => {
    await seedDuelQuestionBank(t.db);
    const creator = await insertUser(t.db, { email: 'exp-c@example.uz', name: 'Creator' });
    const opp = await insertUser(t.db, { email: 'exp-o@example.uz', name: 'Opponent' });

    const t0 = new Date('2026-12-08T10:00:00.000Z');
    let now = t0;
    const { app } = buildTestApp({
      db: { ping: () => Promise.resolve(true), db: t.db },
      now: () => now,
    });
    const cCookie = await makeAccessCookie(creator.id, now);

    const makeFinishedDuel = async () => {
      now = t0;
      const d = createDuelResponseSchema.parse(
        (await request(app).post('/api/duels').set('Cookie', cCookie).send({ mode: 'link' })).body,
      );
      await request(app).post(`/api/attempts/${d.attemptId}/finish`).set('Cookie', cCookie);
      return d;
    };

    const duelWithin = await makeFinishedDuel();
    const duelJoinExpired = await makeFinishedDuel();
    const duelGetExpired = await makeFinishedDuel();

    const expiresAtMs = t0.getTime() + DUEL_LINK_TTL_DAYS * 86_400_000;

    now = new Date(expiresAtMs - 1_000);
    const oCookieBefore = await makeAccessCookie(opp.id, now);
    const joinBeforeExpiry = await request(app)
      .post(`/api/duels/${duelWithin.slug}/join`)
      .set('Cookie', oCookieBefore);
    expect(joinBeforeExpiry.status).toBe(200);

    now = new Date(expiresAtMs + 1_000);
    const oCookieAfter = await makeAccessCookie(opp.id, now);
    const joinAfterExpiry = await request(app)
      .post(`/api/duels/${duelJoinExpired.slug}/join`)
      .set('Cookie', oCookieAfter);
    expect(joinAfterExpiry.status).toBe(410);
    expect(errorBody(joinAfterExpiry).error.code).toBe('GONE');

    const [expiredRowAfterJoin] = await t.db
      .select()
      .from(duels)
      .where(eq(duels.slug, duelJoinExpired.slug));
    expect(expiredRowAfterJoin!.status).toBe('expired');

    const getAfterExpiry = await request(app)
      .get(`/api/duels/${duelGetExpired.slug}`)
      .set('Cookie', oCookieAfter);
    expect(getAfterExpiry.status).toBe(200);
    expect(duelViewResponseSchema.parse(getAfterExpiry.body).status).toBe('expired');

    const [expiredRowAfterGet] = await t.db
      .select()
      .from(duels)
      .where(eq(duels.slug, duelGetExpired.slug));
    expect(expiredRowAfterGet!.status).toBe('expired');

    const joinAlreadyExpired = await request(app)
      .post(`/api/duels/${duelGetExpired.slug}/join`)
      .set('Cookie', oCookieAfter);
    expect(joinAlreadyExpired.status).toBe(410);
  });

  it('allows only one seat 2 under concurrent joins and makes concurrent repeat joins idempotent', async () => {
    await seedDuelQuestionBank(t.db);
    const creator = await insertUser(t.db, { email: 'race-c@example.uz', name: 'Creator' });
    const oppB = await insertUser(t.db, { email: 'race-b@example.uz', name: 'User B' });
    const oppC = await insertUser(t.db, { email: 'race-c2@example.uz', name: 'User C' });

    const { app } = buildTestApp({ db: { ping: () => Promise.resolve(true), db: t.db } });
    const cCookie = await makeAccessCookie(creator.id);
    const bCookie = await makeAccessCookie(oppB.id);
    const c2Cookie = await makeAccessCookie(oppC.id);

    const d1 = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', cCookie).send({ mode: 'link' })).body,
    );
    await request(app).post(`/api/attempts/${d1.attemptId}/finish`).set('Cookie', cCookie);

    const [rB, rC] = await Promise.all([
      request(app).post(`/api/duels/${d1.slug}/join`).set('Cookie', bCookie),
      request(app).post(`/api/duels/${d1.slug}/join`).set('Cookie', c2Cookie),
    ]);
    expect([rB.status, rC.status].sort()).toEqual([200, 409]);

    const [duel1Row] = await t.db.select().from(duels).where(eq(duels.slug, d1.slug));
    const d1Seats = await t.db
      .select()
      .from(duelParticipants)
      .where(eq(duelParticipants.duelId, duel1Row!.id));
    expect(d1Seats.filter((s) => s.seat === 2)).toHaveLength(1);

    const d2 = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', cCookie).send({ mode: 'link' })).body,
    );
    await request(app).post(`/api/attempts/${d2.attemptId}/finish`).set('Cookie', cCookie);

    const [rep1, rep2] = await Promise.all([
      request(app).post(`/api/duels/${d2.slug}/join`).set('Cookie', bCookie),
      request(app).post(`/api/duels/${d2.slug}/join`).set('Cookie', bCookie),
    ]);
    expect(rep1.status).toBe(200);
    expect(rep2.status).toBe(200);
    expect(joinDuelResponseSchema.parse(rep1.body)).toEqual(
      joinDuelResponseSchema.parse(rep2.body),
    );
  });

  it('paginates /api/me/duels newest first, hides unfinished opponent scores, and lazily expires stale waiting duels', async () => {
    await seedDuelQuestionBank(t.db);
    const creator = await insertUser(t.db, { email: 'list-c@example.uz', name: 'Creator' });
    const opp = await insertUser(t.db, { email: 'list-o@example.uz', name: 'Opponent' });
    const outsider = await insertUser(t.db, { email: 'list-x@example.uz', name: 'Outsider' });

    let now = new Date('2026-12-08T08:00:00.000Z');
    const { app } = buildTestApp({
      db: { ping: () => Promise.resolve(true), db: t.db },
      now: () => now,
    });
    const cCookie = await makeAccessCookie(creator.id, now);
    const oCookie = await makeAccessCookie(opp.id, now);
    const xCookie = await makeAccessCookie(outsider.id, now);

    const d1 = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', cCookie).send({ mode: 'link' })).body,
    );
    await request(app).post(`/api/attempts/${d1.attemptId}/finish`).set('Cookie', cCookie);

    now = new Date('2026-12-08T08:05:00.000Z');
    const d2 = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', cCookie).send({ mode: 'link' })).body,
    );
    await request(app).post(`/api/attempts/${d2.attemptId}/finish`).set('Cookie', cCookie);
    await request(app).post(`/api/duels/${d2.slug}/join`).set('Cookie', oCookie);

    now = new Date('2026-12-08T08:10:00.000Z');
    const d3 = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', cCookie).send({ mode: 'link' })).body,
    );

    const page1 = myDuelsResponseSchema.parse(
      (await request(app).get('/api/me/duels?page=1&size=2').set('Cookie', cCookie)).body,
    );
    expect(page1.total).toBe(3);
    expect(page1.page).toBe(1);
    expect(page1.size).toBe(2);
    expect(page1.items.map((i) => i.slug)).toEqual([d3.slug, d2.slug]);
    expect(page1.items[0]!.opponentName).toBeNull();
    expect(page1.items[1]!.opponentName).toBe('Opponent');
    expect(page1.items[1]!.opponentCorrectCount).toBeNull();

    const page2 = myDuelsResponseSchema.parse(
      (await request(app).get('/api/me/duels?page=2&size=2').set('Cookie', cCookie)).body,
    );
    expect(page2.items.map((i) => i.slug)).toEqual([d1.slug]);

    const beyondLastPage = myDuelsResponseSchema.parse(
      (await request(app).get('/api/me/duels?page=99&size=2').set('Cookie', cCookie)).body,
    );
    expect(beyondLastPage).toEqual({ items: [], total: 3, page: 99, size: 2 });

    const outsiderList = myDuelsResponseSchema.parse(
      (await request(app).get('/api/me/duels').set('Cookie', xCookie)).body,
    );
    expect(outsiderList).toEqual({ items: [], total: 0, page: 1, size: 10 });

    now = new Date(now.getTime() + (DUEL_LINK_TTL_DAYS + 1) * 86_400_000);
    const cCookieAfter = await makeAccessCookie(creator.id, now);
    const expiredList = myDuelsResponseSchema.parse(
      (await request(app).get('/api/me/duels?page=1&size=10').set('Cookie', cCookieAfter)).body,
    );
    const expiredStatuses = new Map(expiredList.items.map((i) => [i.slug, i.status]));
    expect(expiredStatuses.get(d3.slug)).toBe('expired');
    expect(expiredStatuses.get(d1.slug)).toBe('expired');
    expect(expiredStatuses.get(d2.slug)).toBe('in_progress');
  });

  it('returns 404 for unknown duel slug and rolls back cleanly when question bank is empty', async () => {
    const user = await insertUser(t.db, { email: 'empty@example.uz', name: 'Empty' });
    const { app } = buildTestApp({ db: { ping: () => Promise.resolve(true), db: t.db } });
    const cookie = await makeAccessCookie(user.id);

    const notFoundGet = await request(app).get('/api/duels/MissingSlug1').set('Cookie', cookie);
    expect(notFoundGet.status).toBe(404);

    const notFoundJoin = await request(app)
      .post('/api/duels/MissingSlug1/join')
      .set('Cookie', cookie);
    expect(notFoundJoin.status).toBe(404);

    const createEmpty = await request(app)
      .post('/api/duels')
      .set('Cookie', cookie)
      .send({ mode: 'link' });
    expect(createEmpty.status).toBe(404);
    expect(await t.db.select().from(duels)).toHaveLength(0);
    expect(await t.db.select().from(attempts)).toHaveLength(0);
  });

  it('rejects joining abandoned duels with 409 and live duels in DB with 503', async () => {
    await seedDuelQuestionBank(t.db);
    const creator = await insertUser(t.db, { email: 'ab-c@example.uz', name: 'Creator' });
    const opp = await insertUser(t.db, { email: 'ab-o@example.uz', name: 'Opp' });
    const { app } = buildTestApp({ db: { ping: () => Promise.resolve(true), db: t.db } });
    const oCookie = await makeAccessCookie(opp.id);

    const future = new Date(Date.now() + 86_400_000);
    await t.db.insert(duels).values([
      {
        slug: 'Abandon123',
        mode: 'link',
        status: 'abandoned',
        creatorId: creator.id,
        questionIds: ['duel_mcq_01'],
        optionOrders: [[0, 1, 2, 3]],
        secondsPerQuestion: 0,
        expiresAt: future,
      },
      {
        slug: 'LiveRow123',
        mode: 'live',
        status: 'waiting',
        creatorId: creator.id,
        questionIds: ['duel_mcq_01'],
        optionOrders: [[0, 1, 2, 3]],
        secondsPerQuestion: 30,
        expiresAt: future,
      },
    ]);

    const abandonRes = await request(app).post('/api/duels/Abandon123/join').set('Cookie', oCookie);
    expect(abandonRes.status).toBe(409);

    const liveRes = await request(app).post('/api/duels/LiveRow123/join').set('Cookie', oCookie);
    expect(liveRes.status).toBe(503);
    expect(errorBody(liveRes).error.code).toBe('LIVE_UNAVAILABLE');
  });

  it('keeps active duel attempts independent of practice/active attempts for both seats', async () => {
    await seedDuelQuestionBank(t.db);
    const userA = await insertUser(t.db, { email: 'indep-a@example.uz', name: 'Player A' });
    const userB = await insertUser(t.db, { email: 'indep-b@example.uz', name: 'Player B' });
    const { app } = buildTestApp({ db: { ping: () => Promise.resolve(true), db: t.db } });
    const aCookie = await makeAccessCookie(userA.id);
    const bCookie = await makeAccessCookie(userB.id);

    const d1 = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', aCookie).send({ mode: 'link' })).body,
    );

    const aActiveBeforePractice = activeAttemptResponseSchema.parse(
      (await request(app).get('/api/attempts/active').set('Cookie', aCookie)).body,
    );
    expect(aActiveBeforePractice.attempt).toBeNull();

    const pA = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', aCookie)
          .send({ kind: 'practice', topicId: 'konstitutsiya' })
      ).body,
    );
    const aActiveDuringPractice = activeAttemptResponseSchema.parse(
      (await request(app).get('/api/attempts/active').set('Cookie', aCookie)).body,
    );
    expect(aActiveDuringPractice.attempt?.id).toBe(pA.id);

    const pAFin = await request(app).post(`/api/attempts/${pA.id}/finish`).set('Cookie', aCookie);
    expect(pAFin.status).toBe(200);

    const d2 = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', aCookie).send({ mode: 'link' })).body,
    );

    const [a1Row] = await t.db.select().from(attempts).where(eq(attempts.id, d1.attemptId!));
    const [a2Row] = await t.db.select().from(attempts).where(eq(attempts.id, d2.attemptId!));
    expect(a1Row!.status).toBe('active');
    expect(a2Row!.status).toBe('active');

    const d1FinA = await request(app)
      .post(`/api/attempts/${d1.attemptId}/finish`)
      .set('Cookie', aCookie);
    expect(d1FinA.status).toBe(200);
    const d2FinA = await request(app)
      .post(`/api/attempts/${d2.attemptId}/finish`)
      .set('Cookie', aCookie);
    expect(d2FinA.status).toBe(200);

    const pB1 = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', bCookie)
          .send({ kind: 'practice', topicId: 'konstitutsiya' })
      ).body,
    );
    const joinedD1 = joinDuelResponseSchema.parse(
      (await request(app).post(`/api/duels/${d1.slug}/join`).set('Cookie', bCookie)).body,
    );

    const bActiveAfterJoin = activeAttemptResponseSchema.parse(
      (await request(app).get('/api/attempts/active').set('Cookie', bCookie)).body,
    );
    expect(bActiveAfterJoin.attempt?.id).toBe(pB1.id);

    const pB2 = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', bCookie)
          .send({ kind: 'practice', topicId: 'mehnat' })
      ).body,
    );
    const [pB1Row] = await t.db.select().from(attempts).where(eq(attempts.id, pB1.id));
    const [pB2Row] = await t.db.select().from(attempts).where(eq(attempts.id, pB2.id));
    const [d1BAttemptRow] = await t.db
      .select()
      .from(attempts)
      .where(eq(attempts.id, joinedD1.attemptId!));
    expect(pB1Row!.status).toBe('expired');
    expect(pB2Row!.status).toBe('active');
    expect(d1BAttemptRow!.status).toBe('active');

    const d1FinB = await request(app)
      .post(`/api/attempts/${joinedD1.attemptId}/finish`)
      .set('Cookie', bCookie);
    expect(d1FinB.status).toBe(200);

    const settledD1 = duelViewResponseSchema.parse(
      (await request(app).get(`/api/duels/${d1.slug}`).set('Cookie', aCookie)).body,
    );
    expect(settledD1.status).toBe('finished');
  });
});
