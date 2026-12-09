import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { asc, eq } from 'drizzle-orm';
import { io as createClient } from 'socket.io-client';
import type { Socket as ClientSocket } from 'socket.io-client';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { captureLogger } from '../../../../tests/helpers/capture-logger.js';
import { insertTopic, insertUser } from '../../../../tests/helpers/db-fixtures.js';
import { errorBody } from '../../../../tests/helpers/http.js';
import { buildTestApp } from '../../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../../tests/setup/db.js';
import { signAccessToken } from '../../../core/auth/tokens.js';
import {
  ACCESS_COOKIE_NAME,
  DEFAULT_APP_URL,
  DEV_JWT_ACCESS_SECRET,
  REWARD_PER_NEW,
} from '../../../core/config/constants.js';
import {
  DUEL_LIVE_SECONDS_PER_QUESTION,
  DUEL_LIVE_WAITING_TTL_MS,
  DUEL_QUESTION_COUNT,
  SOCKET_IO_PATH,
} from '../../../core/config/duels.js';
import type { Database } from '../../../core/db/client.js';
import { users } from '../../../core/db/schema/accounts.js';
import {
  attemptItems,
  attempts,
  duelParticipants,
  duels,
  ledger,
} from '../../../core/db/schema/activity.js';
import { questions } from '../../../core/db/schema/content.js';
import { createSocketServer } from '../../../core/realtime/socket-server.js';
import type { Tx } from '../../../core/db/tx.js';
import { attemptViewSchema } from '../../practice/attempts.schema.js';
import { createRewardsService } from '../../progress/rewards.service.js';
import { createDuelPolicy } from '../duels.kind-policy.js';
import {
  createDuelResponseSchema,
  duelViewResponseSchema,
  joinDuelResponseSchema,
  myDuelsResponseSchema,
} from '../duels.schema.js';
import {
  LIVE_CLIENT_EVENTS,
  LIVE_SERVER_EVENTS,
  duelFinishedEventSchema,
  duelQuestionEventSchema,
} from './live.events.js';
import type { DuelQuestionEvent } from './live.events.js';
import { attachLiveDuelGateway } from './live.gateway.js';
import { createLiveDuelService } from './live.service.js';
import { createMemoryLiveStateStore } from './live.state.js';
import { createLiveTimers } from './live.timers.js';

const t = useTestDb();
const openSockets: ClientSocket[] = [];
const cleanups: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const sock of openSockets.splice(0)) {
    sock.disconnect();
  }
  for (const cleanup of cleanups.splice(0).reverse()) {
    await cleanup();
  }
});

async function makeAccessCookie(userId: string, now?: Date): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role: 'user' },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15, ...(now ? { now } : {}) },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

async function seedLiveQuestionBank(db: Database): Promise<string[]> {
  const topicA = await insertTopic(db, { id: 'live-konstitutsiya', sort: 1 });
  const topicB = await insertTopic(db, { id: 'live-mehnat', sort: 2 });

  const ids: string[] = [];
  const rows: (typeof questions.$inferInsert)[] = [];
  for (let i = 1; i <= 30; i += 1) {
    const id = `live_mcq_${String(i).padStart(2, '0')}`;
    ids.push(id);
    rows.push({
      id,
      topicId: i % 2 === 0 ? topicA.id : topicB.id,
      type: 'mcq',
      bank: 'practice',
      text: { uz: `Live Savol ${i}` },
      options: [
        { uz: `Opt 0 (${id})` },
        { uz: `Opt 1 (${id})` },
        { uz: `Opt 2 (${id})` },
        { uz: `Opt 3 (${id})` },
      ],
      correctIndex: 1,
      explanation: { uz: `Live Izoh ${i}` },
      isActive: true,
    });
  }

  await db.insert(questions).values(rows).onConflictDoNothing();
  return ids;
}

describe('live duels persistence, guards, settlement, and recovery (Postgres)', () => {
  it('enforces 503 when live store unavailable and rolls back DB + Redis lock on empty bank', async () => {
    const user = await insertUser(t.db, { email: 'live-empty@example.uz', name: 'Empty Bank' });
    const cookie = await makeAccessCookie(user.id);

    const noStoreApp = buildTestApp({ db: { ping: () => Promise.resolve(true), db: t.db } }).app;
    const unavailRes = await request(noStoreApp)
      .post('/api/duels')
      .set('Cookie', cookie)
      .send({ mode: 'live' });
    expect(unavailRes.status).toBe(503);
    expect(errorBody(unavailRes).error.code).toBe('LIVE_UNAVAILABLE');

    const store = createMemoryLiveStateStore();
    const { app } = buildTestApp({
      db: { ping: () => Promise.resolve(true), db: t.db },
      liveStateStore: store,
    });

    const emptyRes = await request(app)
      .post('/api/duels')
      .set('Cookie', cookie)
      .send({ mode: 'live' });
    expect(emptyRes.status).toBe(404);
    expect(errorBody(emptyRes).error.code).toBe('NOT_FOUND');

    expect(await t.db.select().from(duels)).toHaveLength(0);
    expect(await store.getUserActiveDuel(user.id)).toBeNull();
  });

  it('creates and joins live duels, enforces one-active-duel under concurrency, cleans stale pointers, and checks exact expiry boundaries', async () => {
    await seedLiveQuestionBank(t.db);
    const u1 = await insertUser(t.db, { email: 'live-c@example.uz', name: 'Live Creator' });
    const u2 = await insertUser(t.db, { email: 'live-j@example.uz', name: 'Live Joiner' });
    const u3 = await insertUser(t.db, { email: 'live-3@example.uz', name: 'Live Third' });

    let now = new Date('2026-12-08T10:00:00.000Z');
    const store = createMemoryLiveStateStore({ now: () => now });
    const createdHooks: string[] = [];
    const joinedHooks: string[] = [];
    const expiredHooks: string[] = [];

    const { app } = buildTestApp({
      db: { ping: () => Promise.resolve(true), db: t.db },
      now: () => now,
      liveStateStore: store,
      onLiveDuelCreated: (s) => {
        createdHooks.push(s.duelId);
      },
      onLiveSeatJoined: (s) => {
        joinedHooks.push(s.duelId);
      },
      onLiveDuelExpired: (duelId) => {
        expiredHooks.push(duelId);
      },
    });

    const c1 = await makeAccessCookie(u1.id, now);
    const c2 = await makeAccessCookie(u2.id, now);
    const c3 = await makeAccessCookie(u3.id, now);

    // Concurrent create by u1 -> strictly [201, 409]
    const [raceA, raceB] = await Promise.all([
      request(app).post('/api/duels').set('Cookie', c1).send({ mode: 'live' }),
      request(app).post('/api/duels').set('Cookie', c1).send({ mode: 'live' }),
    ]);
    const createStatuses = [raceA.status, raceB.status].sort((a, b) => a - b);
    expect(createStatuses).toEqual([201, 409]);
    const loserCreateRes = raceA.status === 409 ? raceA : raceB;
    expect(errorBody(loserCreateRes).error.code).toBe('DUEL_ALREADY_ACTIVE');

    const createdRes = raceA.status === 201 ? raceA : raceB;
    const createdBody = createDuelResponseSchema.parse(createdRes.body);
    expect(createdBody.attemptId).toBeNull();
    expect(createdHooks).toHaveLength(1);

    const [duelRow] = await t.db.select().from(duels).where(eq(duels.slug, createdBody.slug));
    expect(duelRow).toBeDefined();
    if (!duelRow) throw new Error('Expected duelRow');
    expect(duelRow.mode).toBe('live');
    expect(duelRow.status).toBe('waiting');
    expect(duelRow.secondsPerQuestion).toBe(DUEL_LIVE_SECONDS_PER_QUESTION);
    expect(duelRow.expiresAt.getTime()).toBe(now.getTime() + DUEL_LIVE_WAITING_TTL_MS);
    expect(duelRow.questionIds).toHaveLength(DUEL_QUESTION_COUNT);

    expect(await t.db.select().from(attempts)).toHaveLength(0);
    expect(await store.getUserActiveDuel(u1.id)).toBe(duelRow.id);
    const initialLiveState = await store.get(duelRow.id);
    expect(initialLiveState?.phase).toBe('lobby');
    expect(initialLiveState?.questions).toHaveLength(DUEL_QUESTION_COUNT);

    // 2nd active create rejected cleanly with DUEL_ALREADY_ACTIVE
    const secondCreate = await request(app)
      .post('/api/duels')
      .set('Cookie', c1)
      .send({ mode: 'live' });
    expect(secondCreate.status).toBe(409);
    expect(errorBody(secondCreate).error.code).toBe('DUEL_ALREADY_ACTIVE');

    // Creator cannot join own duel
    const selfJoin = await request(app)
      .post(`/api/duels/${createdBody.slug}/join`)
      .set('Cookie', c1);
    expect(selfJoin.status).toBe(403);

    // Boundary -1ms: still waiting & joinable by u2, while concurrent join by u3 hits 409
    now = new Date(duelRow.expiresAt.getTime() - 1);
    const getBeforeExpiry = duelViewResponseSchema.parse(
      (await request(app).get(`/api/duels/${createdBody.slug}`).set('Cookie', c1)).body,
    );
    expect(getBeforeExpiry.status).toBe('waiting');

    const [joinU2, joinU3] = await Promise.all([
      request(app).post(`/api/duels/${createdBody.slug}/join`).set('Cookie', c2),
      request(app).post(`/api/duels/${createdBody.slug}/join`).set('Cookie', c3),
    ]);
    expect([joinU2.status, joinU3.status].sort((a, b) => a - b)).toEqual([200, 409]);

    const winnerJoinerCookie = joinU2.status === 200 ? c2 : c3;
    const winnerJoinerId = joinU2.status === 200 ? u2.id : u3.id;
    const loserJoinerCookie = joinU2.status === 200 ? c3 : c2;

    const joinBody = joinDuelResponseSchema.parse((joinU2.status === 200 ? joinU2 : joinU3).body);
    expect(joinBody).toEqual({ slug: createdBody.slug, attemptId: null });
    expect(joinedHooks).toEqual([duelRow.id]);
    expect(await store.getUserActiveDuel(winnerJoinerId)).toBe(duelRow.id);

    // Repeat join by seat 2 is idempotent
    const repeatJoin = await request(app)
      .post(`/api/duels/${createdBody.slug}/join`)
      .set('Cookie', winnerJoinerCookie);
    expect(repeatJoin.status).toBe(200);
    expect(joinDuelResponseSchema.parse(repeatJoin.body)).toEqual(joinBody);

    // Duel is now full, even a new live duel for loserJoiner works since loser wasn't locked
    const u3Create = await request(app)
      .post('/api/duels')
      .set('Cookie', loserJoinerCookie)
      .send({ mode: 'live' });
    expect(u3Create.status).toBe(201);
    const u3Slug = createDuelResponseSchema.parse(u3Create.body).slug;
    const [u3Duel] = await t.db.select().from(duels).where(eq(duels.slug, u3Slug));
    expect(u3Duel).toBeDefined();

    // Advance to exact expiresAt (+0ms past expiry) on u3Duel -> 410 GONE on join + Redis cleanup
    now = new Date(u3Duel!.expiresAt.getTime());
    const thirdUser = await insertUser(t.db, { email: 'live-4@example.uz', name: 'Live Fourth' });
    const c4 = await makeAccessCookie(thirdUser.id, now);
    const expiredJoin = await request(app).post(`/api/duels/${u3Slug}/join`).set('Cookie', c4);
    expect(expiredJoin.status).toBe(410);
    expect(errorBody(expiredJoin).error.code).toBe('GONE');
    expect(expiredHooks).toContain(u3Duel!.id);
    expect(await store.get(u3Duel!.id)).toBeNull();
    expect(await store.getUserActiveDuel(u3Duel!.creatorId)).toBeNull();

    // Stale Redis user pointer pointing to terminal duel row in DB is cleaned automatically on create
    await t.db
      .update(duels)
      .set({ status: 'finished', finishedAt: now })
      .where(eq(duels.id, duelRow.id));
    expect(await store.getUserActiveDuel(u1.id)).toBe(duelRow.id);

    const c1AfterExpiry = await makeAccessCookie(u1.id, now);
    const afterTerminalCreate = await request(app)
      .post('/api/duels')
      .set('Cookie', c1AfterExpiry)
      .send({ mode: 'live' });
    expect(afterTerminalCreate.status).toBe(201);
    const freshSlug = createDuelResponseSchema.parse(afterTerminalCreate.body).slug;
    const [freshDuel] = await t.db.select().from(duels).where(eq(duels.slug, freshSlug));
    expect(await store.getUserActiveDuel(u1.id)).toBe(freshDuel!.id);

    // Lazy waiting expiry via GET /api/me/duels
    now = new Date(freshDuel!.expiresAt.getTime());
    const c1Final = await makeAccessCookie(u1.id, now);
    const myList = myDuelsResponseSchema.parse(
      (await request(app).get('/api/me/duels').set('Cookie', c1Final)).body,
    );
    const listedFresh = myList.items.find((item) => item.slug === freshSlug);
    expect(listedFresh?.status).toBe('expired');
    expect(await store.getUserActiveDuel(u1.id)).toBeNull();
    expect(await store.get(freshDuel!.id)).toBeNull();
  });

  it('guards active live duel attempts from REST endpoints, unlocks review after settlement, and pays rewards once', async () => {
    await seedLiveQuestionBank(t.db);
    const u1 = await insertUser(t.db, { email: 'guard-1@example.uz', name: 'Guard One' });
    const u2 = await insertUser(t.db, { email: 'guard-2@example.uz', name: 'Guard Two' });

    const now = new Date('2026-12-08T11:00:00.000Z');
    const store = createMemoryLiveStateStore({ now: () => now });
    const { app } = buildTestApp({
      db: { ping: () => Promise.resolve(true), db: t.db },
      now: () => now,
      liveStateStore: store,
    });
    const c1 = await makeAccessCookie(u1.id, now);
    const c2 = await makeAccessCookie(u2.id, now);

    const created = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', c1).send({ mode: 'live' })).body,
    );
    await request(app).post(`/api/duels/${created.slug}/join`).set('Cookie', c2);
    const [duelRow] = await t.db.select().from(duels).where(eq(duels.slug, created.slug));
    expect((await store.get(duelRow!.id))?.seat2?.userId).toBe(u2.id);

    // POST /api/attempts { kind: 'duel' } rejects at Zod validation (422) AND duel policy gate skips mode='live' (403)
    const restDuelAttempt = await request(app)
      .post('/api/attempts')
      .set('Cookie', c1)
      .send({ kind: 'duel' });
    expect(restDuelAttempt.status).toBe(422);
    await expect(
      createDuelPolicy().gate({
        tx: t.db as unknown as Tx,
        user: {
          id: u1.id,
          email: u1.email,
          name: u1.name,
          role: 'user',
          isOwner: false,
          locale: 'uz',
          proUntil: null,
          coins: 0,
          xp: 0,
          attemptsCount: 0,
          bestPercent: null,
          bestGrade: null,
        },
        now,
        input: { kind: 'duel' },
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 });

    const liveService = createLiveDuelService({
      db: t.db,
      liveStateStore: store,
      rewardsHook: createRewardsService({ redis: null, logger: captureLogger().logger }),
      logger: captureLogger().logger,
      now: () => now,
    });

    const { seat1AttemptId, seat2AttemptId } = await liveService.createAttemptsForLiveDuel({
      duelId: duelRow!.id,
      now,
    });
    expect(seat1AttemptId).not.toBe(seat2AttemptId);

    // Calling createAttemptsForLiveDuel again while in_progress is idempotent
    const repeatCreateAttempts = await liveService.createAttemptsForLiveDuel({
      duelId: duelRow!.id,
      now,
    });
    expect(repeatCreateAttempts).toEqual({ seat1AttemptId, seat2AttemptId });

    // All REST attempt actions are blocked with 403 while live duel is active
    for (const [cookie, attemptId] of [
      [c1, seat1AttemptId],
      [c2, seat2AttemptId],
    ] as const) {
      expect(
        (await request(app).get(`/api/attempts/${attemptId}`).set('Cookie', cookie)).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .post(`/api/attempts/${attemptId}/answers`)
            .set('Cookie', cookie)
            .send({ position: 0, answer: { selectedIndex: 0 } })
        ).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .post(`/api/attempts/${attemptId}/flag`)
            .set('Cookie', cookie)
            .send({ position: 0 })
        ).status,
      ).toBe(403);
      expect(
        (await request(app).post(`/api/attempts/${attemptId}/finish`).set('Cookie', cookie)).status,
      ).toBe(403);
    }

    const firstRecord = await liveService.recordLiveAnswer({
      attemptId: seat1AttemptId,
      position: 0,
      choice: 2,
      isCorrect: true,
      answeredAt: new Date(now.getTime() + 2_000),
    });
    const duplicateRecord = await liveService.recordLiveAnswer({
      attemptId: seat1AttemptId,
      position: 0,
      choice: 3,
      isCorrect: false,
      answeredAt: new Date(now.getTime() + 4_000),
    });
    const firstAnsweredAt = new Date(now.getTime() + 2_000);
    expect(firstRecord).toEqual({ choice: 2, answeredAt: firstAnsweredAt });
    expect(duplicateRecord).toEqual({ choice: 2, answeredAt: firstAnsweredAt });
    expect(
      await liveService.loadStoredLiveAnswers({
        attemptIds: [seat1AttemptId, seat2AttemptId],
        position: 0,
      }),
    ).toEqual([{ attemptId: seat1AttemptId, choice: 2, answeredAt: firstAnsweredAt }]);
    expect(
      await liveService.loadStoredLiveAnswers({ attemptIds: [seat1AttemptId], position: 1 }),
    ).toEqual([]);
    expect(
      await liveService.recordLiveAnswer({
        attemptId: randomUUID(),
        position: 0,
        choice: 1,
        isCorrect: false,
        answeredAt: now,
      }),
    ).toBeNull();

    // Rollback proof: failing rewardsHook inside finalizeLiveDuel leaves DB & Redis intact
    const failingService = createLiveDuelService({
      db: t.db,
      liveStateStore: store,
      rewardsHook: {
        awardAttemptRewards: vi.fn().mockRejectedValue(new Error('ledger boom')),
      },
      logger: captureLogger().logger,
      now: () => now,
    });
    await expect(
      failingService.finalizeLiveDuel({
        duelId: duelRow!.id,
        status: 'finished',
        winnerSeat: 1,
        finishedAt: new Date(now.getTime() + 10_000),
        seats: [
          {
            seat: 1,
            userId: u1.id,
            attemptId: seat1AttemptId,
            correctCount: 1,
            durationMs: 2_000,
            result: 'win',
          },
          {
            seat: 2,
            userId: u2.id,
            attemptId: seat2AttemptId,
            correctCount: 0,
            durationMs: 0,
            result: 'lose',
          },
        ],
      }),
    ).rejects.toThrow('ledger boom');

    const [afterRollbackDuel] = await t.db.select().from(duels).where(eq(duels.id, duelRow!.id));
    expect(afterRollbackDuel?.status).toBe('in_progress');
    expect(await store.getUserActiveDuel(u1.id)).toBe(duelRow!.id);
    expect(await t.db.select().from(ledger)).toHaveLength(0);

    // Real settlement + replay idempotency
    const finalizePayload = {
      duelId: duelRow!.id,
      status: 'finished' as const,
      winnerSeat: 1 as const,
      finishedAt: new Date(now.getTime() + 15_000),
      seats: [
        {
          seat: 1 as const,
          userId: u1.id,
          attemptId: seat1AttemptId,
          correctCount: 1,
          durationMs: 2_000,
          result: 'win' as const,
        },
        {
          seat: 2 as const,
          userId: u2.id,
          attemptId: seat2AttemptId,
          correctCount: 0,
          durationMs: 0,
          result: 'lose' as const,
        },
      ],
    };
    const firstFinalize = await liveService.finalizeLiveDuel(finalizePayload);
    expect(firstFinalize.finalized).toBe(true);
    const replayFinalize = await liveService.finalizeLiveDuel(finalizePayload);
    expect(replayFinalize.finalized).toBe(false);

    const [settledU1] = await t.db.select().from(users).where(eq(users.id, u1.id));
    expect(settledU1?.coins).toBe(REWARD_PER_NEW);
    expect(settledU1?.xp).toBe(REWARD_PER_NEW);
    expect(settledU1?.attemptsCount).toBe(1);
    expect(settledU1?.bestPercent).toBeNull();
    expect(settledU1?.bestGrade).toBeNull();

    const ledgerRows = await t.db.select().from(ledger);
    expect(ledgerRows).toHaveLength(1);
    expect(ledgerRows[0]?.userId).toBe(u1.id);
    expect(ledgerRows[0]?.coinsDelta).toBe(REWARD_PER_NEW);
    expect(await store.get(duelRow!.id)).toBeNull();
    expect(await store.getUserActiveDuel(u1.id)).toBeNull();
    expect(await store.getUserActiveDuel(u2.id)).toBeNull();

    // Post-settlement review works via REST for each owner
    const reviewRes = await request(app).get(`/api/attempts/${seat1AttemptId}`).set('Cookie', c1);
    expect(reviewRes.status).toBe(200);
    const parsedReview = attemptViewSchema.parse(reviewRes.body);
    expect(parsedReview.status).toBe('finished');
    expect(parsedReview.correctCount).toBe(1);
  });

  it('plays an end-to-end Socket.IO live duel backed by real Postgres and settles both attempts accurately', async () => {
    await seedLiveQuestionBank(t.db);
    const u1 = await insertUser(t.db, { email: 'sock-1@example.uz', name: 'Sock One' });
    const u2 = await insertUser(t.db, { email: 'sock-2@example.uz', name: 'Sock Two' });

    const logger = captureLogger().logger;
    const store = createMemoryLiveStateStore();
    const timers = createLiveTimers();
    const rewardsHook = createRewardsService({ redis: null, logger });
    const liveService = createLiveDuelService({
      db: t.db,
      liveStateStore: store,
      rewardsHook,
      logger,
    });

    const httpServer = createServer();
    const socketServer = createSocketServer({
      httpServer,
      env: { APP_URL: DEFAULT_APP_URL, JWT_ACCESS_SECRET: DEV_JWT_ACCESS_SECRET, TRUST_PROXY: 0 },
      redis: null,
      logger,
      db: t.db,
    });
    const gateway = attachLiveDuelGateway({
      io: socketServer.io,
      liveService,
      liveStateStore: store,
      timers,
      logger,
      loadActiveUser: socketServer.loadActiveUser,
      engineConfig: {
        countdownMs: 30,
        roundMs: 500,
        nextQuestionDelayMs: 20,
        reconnectWindowMs: 250,
      },
    });

    const { app } = buildTestApp({
      db: { ping: () => Promise.resolve(true), db: t.db },
      liveStateStore: store,
      onLiveDuelCreated: gateway.onDuelCreated,
      onLiveSeatJoined: gateway.onSeatJoined,
      onLiveDuelExpired: gateway.onDuelExpired,
    });
    httpServer.on('request', app);

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        resolve();
      });
    });
    const address = httpServer.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}`;

    cleanups.push(async () => {
      gateway.close();
      await socketServer.close();
      await new Promise<void>((resolve) => {
        httpServer.close(() => {
          resolve();
        });
      });
    });

    const c1Cookie = await makeAccessCookie(u1.id);
    const c2Cookie = await makeAccessCookie(u2.id);

    const created = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', c1Cookie).send({ mode: 'live' })).body,
    );
    await request(app).post(`/api/duels/${created.slug}/join`).set('Cookie', c2Cookie);

    const [duelRow] = await t.db.select().from(duels).where(eq(duels.slug, created.slug));
    // Override with 2-question live duel in state store + DB so the real WebSocket match finishes cleanly fast
    const twoQIds = duelRow!.questionIds.slice(0, 2);
    const twoOrders = (duelRow!.optionOrders as number[][]).slice(0, 2);
    await t.db
      .update(duels)
      .set({ questionIds: twoQIds, optionOrders: twoOrders })
      .where(eq(duels.id, duelRow!.id));
    const currentState = await store.get(duelRow!.id);
    expect(currentState).not.toBeNull();
    await store.set({
      ...currentState!,
      questions: currentState!.questions.slice(0, 2),
    });

    const connectClient = async (cookie: string): Promise<ClientSocket> => {
      const client = createClient(baseUrl, {
        path: SOCKET_IO_PATH,
        transports: ['websocket'],
        reconnection: false,
        extraHeaders: { origin: DEFAULT_APP_URL, cookie },
      });
      openSockets.push(client);
      await new Promise<void>((resolve, reject) => {
        client.once('connect', () => {
          resolve();
        });
        client.once('connect_error', (err) => {
          reject(err);
        });
      });
      return client;
    };

    const s1 = await connectClient(c1Cookie);
    const s2 = await connectClient(c2Cookie);
    const s1Questions: DuelQuestionEvent[] = [];
    let s1Finished: unknown = null;
    let s2Finished: unknown = null;

    for (const sock of [s1, s2]) {
      for (const name of Object.values(LIVE_SERVER_EVENTS)) {
        sock.on(name, (payload: unknown) => {
          const serialized = JSON.stringify(payload);
          expect(serialized).not.toContain('correctIndex');
          expect(serialized).not.toContain('explanation');
          expect(serialized).not.toContain('acceptedAnswers');
        });
      }
    }
    s1.on(LIVE_SERVER_EVENTS.QUESTION, (payload: unknown) => {
      s1Questions.push(duelQuestionEventSchema.parse(payload));
    });
    s1.on(LIVE_SERVER_EVENTS.FINISHED, (payload: unknown) => {
      s1Finished = payload;
    });
    s2.on(LIVE_SERVER_EVENTS.FINISHED, (payload: unknown) => {
      s2Finished = payload;
    });

    await s1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: created.slug });
    await s2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: created.slug });
    await s1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await s2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});

    await vi.waitFor(() => {
      expect(s1Questions).toHaveLength(1);
    });
    const q0 = s1Questions[0]!;
    const q0CorrectChoice = q0.options.findIndex((o) => o.uz.startsWith('Opt 1'));
    const q0WrongChoice = (q0CorrectChoice + 1) % 4;

    await Promise.all([
      s1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 0, choice: q0CorrectChoice }),
      s2.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 0, choice: q0WrongChoice }),
    ]);

    await vi.waitFor(() => {
      expect(s1Questions).toHaveLength(2);
    });
    const q1 = s1Questions[1]!;
    const q1CorrectChoice = q1.options.findIndex((o) => o.uz.startsWith('Opt 1'));
    const q1WrongChoice = (q1CorrectChoice + 2) % 4;

    await Promise.all([
      s1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 1, choice: q1CorrectChoice }),
      s2.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 1, choice: q1WrongChoice }),
    ]);

    await vi.waitFor(() => {
      expect(s1Finished).not.toBeNull();
      expect(s2Finished).not.toBeNull();
    });

    const f1 = duelFinishedEventSchema.parse(s1Finished);
    const f2 = duelFinishedEventSchema.parse(s2Finished);
    expect(f1.reason).toBe('completed');
    expect(f1.winnerSeat).toBe(1);
    expect(f1.myAttemptId).not.toBeNull();
    expect(f2.myAttemptId).not.toBeNull();
    expect(f1.myAttemptId).not.toBe(f2.myAttemptId);

    const [settledDuel] = await t.db.select().from(duels).where(eq(duels.id, duelRow!.id));
    expect(settledDuel?.status).toBe('finished');
    expect(settledDuel?.winnerId).toBe(u1.id);

    const participantRows = await t.db
      .select()
      .from(duelParticipants)
      .where(eq(duelParticipants.duelId, duelRow!.id))
      .orderBy(asc(duelParticipants.seat));
    expect(participantRows[0]?.correctCount).toBe(2);
    expect(participantRows[0]?.result).toBe('win');
    expect(participantRows[1]?.correctCount).toBe(0);
    expect(participantRows[1]?.result).toBe('lose');

    const [s1AttemptItems] = [
      await t.db
        .select()
        .from(attemptItems)
        .where(eq(attemptItems.attemptId, f1.myAttemptId!))
        .orderBy(asc(attemptItems.position)),
    ];
    expect(s1AttemptItems).toHaveLength(2);
    expect(s1AttemptItems[0]?.isCorrect).toBe(true);
    expect(s1AttemptItems[1]?.isCorrect).toBe(true);

    expect(await store.get(duelRow!.id)).toBeNull();
    expect(await store.getUserActiveDuel(u1.id)).toBeNull();
    expect(await store.getUserActiveDuel(u2.id)).toBeNull();
  });

  it('recovers in-progress duels as abandoned with partial settlement and sweeps expired waiting duels on boot', async () => {
    await seedLiveQuestionBank(t.db);
    const u1 = await insertUser(t.db, { email: 'boot-1@example.uz', name: 'Boot One' });
    const u2 = await insertUser(t.db, { email: 'boot-2@example.uz', name: 'Boot Two' });
    const u3 = await insertUser(t.db, { email: 'boot-3@example.uz', name: 'Boot Three' });
    const u4 = await insertUser(t.db, { email: 'boot-4@example.uz', name: 'Boot Four' });

    const baseNow = new Date('2026-12-08T12:00:00.000Z');
    const store = createMemoryLiveStateStore({ now: () => baseNow });
    const { app } = buildTestApp({
      db: { ping: () => Promise.resolve(true), db: t.db },
      now: () => baseNow,
      liveStateStore: store,
    });
    const c1 = await makeAccessCookie(u1.id, baseNow);
    const c2 = await makeAccessCookie(u2.id, baseNow);
    const c3 = await makeAccessCookie(u3.id, baseNow);

    // 1. In-progress live duel with 2 recorded answers for u1
    const dActive = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', c1).send({ mode: 'live' })).body,
    );
    await request(app).post(`/api/duels/${dActive.slug}/join`).set('Cookie', c2);
    const [activeDuelRow] = await t.db.select().from(duels).where(eq(duels.slug, dActive.slug));

    const logger = captureLogger().logger;
    const liveService = createLiveDuelService({
      db: t.db,
      liveStateStore: store,
      rewardsHook: createRewardsService({ redis: null, logger }),
      logger,
      now: () => baseNow,
    });
    const { seat1AttemptId } = await liveService.createAttemptsForLiveDuel({
      duelId: activeDuelRow!.id,
      now: baseNow,
    });
    await liveService.recordLiveAnswer({
      attemptId: seat1AttemptId,
      position: 0,
      choice: 1,
      isCorrect: true,
      answeredAt: new Date(baseNow.getTime() + 1_000),
    });
    await liveService.recordLiveAnswer({
      attemptId: seat1AttemptId,
      position: 1,
      choice: 1,
      isCorrect: true,
      answeredAt: new Date(baseNow.getTime() + 2_000),
    });

    // 2. Waiting duel that will expire by bootTime + 20m
    const dExpired = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', c3).send({ mode: 'live' })).body,
    );
    const [expiredDuelRow] = await t.db.select().from(duels).where(eq(duels.slug, dExpired.slug));

    // 3. Waiting duel created with a future expiry surviving bootTime
    const survivingId = randomUUID();
    await t.db.insert(duels).values({
      id: survivingId,
      slug: 'Survive123',
      mode: 'live',
      status: 'waiting',
      creatorId: u4.id,
      questionIds: activeDuelRow!.questionIds,
      optionOrders: activeDuelRow!.optionOrders,
      secondsPerQuestion: 30,
      createdAt: baseNow,
      expiresAt: new Date(baseNow.getTime() + 30 * 60_000),
    });

    // 4. Waiting duel abandoned cleanly via abandonWaitingLiveDuel
    const u5 = await insertUser(t.db, { email: 'boot-5@example.uz', name: 'Boot Five' });
    const c5 = await makeAccessCookie(u5.id, baseNow);
    const dAbandon = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', c5).send({ mode: 'live' })).body,
    );
    const [abandonDuelRow] = await t.db.select().from(duels).where(eq(duels.slug, dAbandon.slug));
    expect(
      await liveService.abandonWaitingLiveDuel({
        duelId: abandonDuelRow!.id,
        finishedAt: new Date(baseNow.getTime() + 5_000),
      }),
    ).toEqual({ abandoned: true, userIds: [u5.id] });
    expect(
      await liveService.abandonWaitingLiveDuel({
        duelId: abandonDuelRow!.id,
        finishedAt: new Date(baseNow.getTime() + 5_000),
      }),
    ).toEqual({ abandoned: false, userIds: [u5.id] });
    expect(await store.getUserActiveDuel(u5.id)).toBeNull();

    // Run boot recovery at +20 minutes (expires dExpired, preserves survivingId)
    const bootTime = new Date(baseNow.getTime() + 20 * 60_000);
    const recovered = await liveService.recoverInProgressLiveDuelsOnBoot(bootTime);
    expect(recovered.abandonedCount).toBe(1);
    expect(recovered.expiredCount).toBe(1);
    expect(recovered.survivingWaiting.map((d) => d.id)).toEqual([survivingId]);

    const [recoveredActive] = await t.db
      .select()
      .from(duels)
      .where(eq(duels.id, activeDuelRow!.id));
    expect(recoveredActive?.status).toBe('abandoned');
    expect(recoveredActive?.winnerId).toBeNull();

    const [settledU1] = await t.db.select().from(users).where(eq(users.id, u1.id));
    expect(settledU1?.coins).toBe(2 * REWARD_PER_NEW);

    const [recoveredExpired] = await t.db
      .select()
      .from(duels)
      .where(eq(duels.id, expiredDuelRow!.id));
    expect(recoveredExpired?.status).toBe('expired');

    expect(await store.get(activeDuelRow!.id)).toBeNull();
    expect(await store.get(expiredDuelRow!.id)).toBeNull();
    expect(await store.getUserActiveDuel(u1.id)).toBeNull();
    expect(await store.getUserActiveDuel(u2.id)).toBeNull();
    expect(await store.getUserActiveDuel(u3.id)).toBeNull();
  });

  it('rebuilds waiting live state when missing from Redis and builds terminal finished events for completed, forfeit, and abandoned duels', async () => {
    await seedLiveQuestionBank(t.db);
    const u1 = await insertUser(t.db, { email: 'rb-1@example.uz', name: 'Rebuild One' });
    const u2 = await insertUser(t.db, { email: 'rb-2@example.uz', name: 'Rebuild Two' });
    const outsider = await insertUser(t.db, { email: 'rb-out@example.uz', name: 'Outsider' });

    const now = new Date('2026-12-08T14:00:00.000Z');
    const store = createMemoryLiveStateStore({ now: () => now });
    const { app } = buildTestApp({
      db: { ping: () => Promise.resolve(true), db: t.db },
      now: () => now,
      liveStateStore: store,
    });
    const c1 = await makeAccessCookie(u1.id, now);
    const c2 = await makeAccessCookie(u2.id, now);
    const logger = captureLogger().logger;
    const liveService = createLiveDuelService({
      db: t.db,
      liveStateStore: store,
      rewardsHook: createRewardsService({ redis: null, logger }),
      logger,
      now: () => now,
    });

    const created = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', c1).send({ mode: 'live' })).body,
    );
    await request(app).post(`/api/duels/${created.slug}/join`).set('Cookie', c2);
    const [duelRow] = await t.db.select().from(duels).where(eq(duels.slug, created.slug));
    expect((await store.get(duelRow!.id))?.seat2?.userId).toBe(u2.id);

    // Delete Redis state, then rebuild from Postgres with both seats
    await store.delete(duelRow!.id);
    expect(await store.get(duelRow!.id)).toBeNull();

    const rebuilt = await liveService.loadOrRebuildWaitingLiveState(duelRow!.id);
    expect(rebuilt).not.toBeNull();
    expect(rebuilt?.phase).toBe('lobby');
    expect(rebuilt?.seat1.userId).toBe(u1.id);
    expect(rebuilt?.seat2?.userId).toBe(u2.id);
    expect(await store.get(duelRow!.id)).not.toBeNull();
    expect(await liveService.loadOrRebuildWaitingLiveState(duelRow!.id)).toEqual(rebuilt);

    // Missing or terminal duel returns null on rebuild
    expect(await liveService.loadOrRebuildWaitingLiveState(randomUUID())).toBeNull();

    // Active duel returns null for buildTerminalFinishedEvent and when cache absent on rebuild
    const { seat1AttemptId, seat2AttemptId } = await liveService.createAttemptsForLiveDuel({
      duelId: duelRow!.id,
      now,
    });
    await store.delete(duelRow!.id);
    expect(await liveService.loadOrRebuildWaitingLiveState(duelRow!.id)).toBeNull();
    expect(await liveService.buildTerminalFinishedEvent(duelRow!.id, u1.id)).toBeNull();

    // Record more correct answers on seat 1 than seat 2, then settle seat 1 as forfeit loser -> reason: 'forfeit'
    await liveService.recordLiveAnswer({
      attemptId: seat1AttemptId,
      position: 0,
      choice: 1,
      isCorrect: true,
      answeredAt: new Date(now.getTime() + 1_000),
    });
    await liveService.recordLiveAnswer({
      attemptId: seat1AttemptId,
      position: 1,
      choice: 1,
      isCorrect: true,
      answeredAt: new Date(now.getTime() + 2_000),
    });
    await liveService.finalizeLiveDuel({
      duelId: duelRow!.id,
      status: 'finished',
      winnerSeat: 2,
      finishedAt: new Date(now.getTime() + 5_000),
      seats: [
        {
          seat: 1,
          userId: u1.id,
          attemptId: seat1AttemptId,
          correctCount: 2,
          durationMs: 2_000,
          result: 'lose',
        },
        {
          seat: 2,
          userId: u2.id,
          attemptId: seat2AttemptId,
          correctCount: 0,
          durationMs: 5_000,
          result: 'win',
        },
      ],
    });

    const forfeitEv1 = await liveService.buildTerminalFinishedEvent(duelRow!.id, u1.id);
    expect(forfeitEv1?.reason).toBe('forfeit');
    expect(forfeitEv1?.winnerSeat).toBe(2);
    expect(forfeitEv1?.forfeitSeat).toBe(1);
    expect(forfeitEv1?.myAttemptId).toBe(seat1AttemptId);
    expect(await liveService.buildTerminalFinishedEvent(duelRow!.id, outsider.id)).toBeNull();

    // Abandoned waiting duel returns reason: 'abandoned'
    const dAb = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', c1).send({ mode: 'live' })).body,
    );
    const [dAbRow] = await t.db.select().from(duels).where(eq(duels.slug, dAb.slug));
    await liveService.abandonWaitingLiveDuel({
      duelId: dAbRow!.id,
      finishedAt: new Date(now.getTime() + 10_000),
    });
    const abEv = await liveService.buildTerminalFinishedEvent(dAbRow!.id, u1.id);
    expect(abEv?.reason).toBe('abandoned');
    expect(abEv?.winnerSeat).toBeNull();
    expect(abEv?.forfeitSeat).toBeNull();
  });

  it('returns 200 for a committed seat 2 when the live publish fails after commit, and repeats idempotently', async () => {
    await seedLiveQuestionBank(t.db);
    const u1 = await insertUser(t.db, { email: 'pub-1@example.uz', name: 'Publish One' });
    const u2 = await insertUser(t.db, { email: 'pub-2@example.uz', name: 'Publish Two' });
    const now = new Date('2026-12-08T15:00:00.000Z');
    const store = createMemoryLiveStateStore({ now: () => now });
    const onLiveSeatJoined = vi.fn().mockRejectedValue(new Error('redis blip'));
    const { app, lines } = buildTestApp({
      db: { ping: () => Promise.resolve(true), db: t.db },
      now: () => now,
      liveStateStore: store,
      onLiveSeatJoined,
    });
    const c1 = await makeAccessCookie(u1.id, now);
    const c2 = await makeAccessCookie(u2.id, now);

    const created = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', c1).send({ mode: 'live' })).body,
    );
    const joinRes = await request(app).post(`/api/duels/${created.slug}/join`).set('Cookie', c2);
    expect(joinRes.status).toBe(200);
    expect(joinDuelResponseSchema.parse(joinRes.body)).toEqual({
      slug: created.slug,
      attemptId: null,
    });
    expect(onLiveSeatJoined).toHaveBeenCalledTimes(1);
    expect(lines.some((l) => l.msg === 'live seat joined publish failed after commit')).toBe(true);

    const [duelRow] = await t.db.select().from(duels).where(eq(duels.slug, created.slug));
    const seats = await t.db
      .select()
      .from(duelParticipants)
      .where(eq(duelParticipants.duelId, duelRow!.id))
      .orderBy(asc(duelParticipants.seat));
    expect(seats.map((s) => s.userId)).toEqual([u1.id, u2.id]);
    expect(await store.getUserActiveDuel(u2.id)).toBe(duelRow!.id);

    const repeat = await request(app).post(`/api/duels/${created.slug}/join`).set('Cookie', c2);
    expect(repeat.status).toBe(200);
    expect(joinDuelResponseSchema.parse(repeat.body)).toEqual({
      slug: created.slug,
      attemptId: null,
    });
  });

  it('expireWaitingLiveDuel keeps Redis state and claims unless the row was actually expired', async () => {
    await seedLiveQuestionBank(t.db);
    const u1 = await insertUser(t.db, { email: 'exp-1@example.uz', name: 'Expire One' });
    const now = new Date('2026-12-08T16:00:00.000Z');
    const store = createMemoryLiveStateStore({ now: () => now });
    const { app } = buildTestApp({
      db: { ping: () => Promise.resolve(true), db: t.db },
      now: () => now,
      liveStateStore: store,
    });
    const logger = captureLogger().logger;
    const liveService = createLiveDuelService({
      db: t.db,
      liveStateStore: store,
      rewardsHook: createRewardsService({ redis: null, logger }),
      logger,
      now: () => now,
    });
    const c1 = await makeAccessCookie(u1.id, now);
    const created = createDuelResponseSchema.parse(
      (await request(app).post('/api/duels').set('Cookie', c1).send({ mode: 'live' })).body,
    );
    const [duelRow] = await t.db.select().from(duels).where(eq(duels.slug, created.slug));
    const expiresAtMs = duelRow!.expiresAt.getTime();

    const early = await liveService.expireWaitingLiveDuel({
      duelId: duelRow!.id,
      now: new Date(expiresAtMs - 1),
    });
    expect(early).toEqual({ expired: false, userIds: [u1.id] });
    expect(await store.get(duelRow!.id)).not.toBeNull();
    expect(await store.getUserActiveDuel(u1.id)).toBe(duelRow!.id);

    await t.db.update(duels).set({ status: 'in_progress' }).where(eq(duels.id, duelRow!.id));
    const running = await liveService.expireWaitingLiveDuel({
      duelId: duelRow!.id,
      now: new Date(expiresAtMs + 60_000),
    });
    expect(running.expired).toBe(false);
    expect(await store.get(duelRow!.id)).not.toBeNull();
    expect(await store.getUserActiveDuel(u1.id)).toBe(duelRow!.id);

    await t.db.update(duels).set({ status: 'waiting' }).where(eq(duels.id, duelRow!.id));
    const [first, second] = await Promise.all([
      liveService.expireWaitingLiveDuel({ duelId: duelRow!.id, now: new Date(expiresAtMs) }),
      liveService.expireWaitingLiveDuel({ duelId: duelRow!.id, now: new Date(expiresAtMs) }),
    ]);
    expect([first.expired, second.expired].sort()).toEqual([false, true]);
    expect(await store.get(duelRow!.id)).toBeNull();
    expect(await store.getUserActiveDuel(u1.id)).toBeNull();
    const [expiredRow] = await t.db.select().from(duels).where(eq(duels.id, duelRow!.id));
    expect(expiredRow?.status).toBe('expired');
  });
});
