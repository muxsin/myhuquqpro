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
import { DUEL_QUESTION_COUNT, SOCKET_IO_PATH } from '../../../core/config/duels.js';
import type { Database } from '../../../core/db/client.js';
import { users } from '../../../core/db/schema/accounts.js';
import { attemptItems, duelParticipants, duels, ledger } from '../../../core/db/schema/activity.js';
import { questions } from '../../../core/db/schema/content.js';
import { createSocketServer } from '../../../core/realtime/socket-server.js';
import { attemptViewSchema } from '../../practice/attempts.schema.js';
import { createRewardsService } from '../../progress/rewards.service.js';
import {
  createDuelResponseSchema,
  duelViewResponseSchema,
  joinDuelResponseSchema,
} from '../duels.schema.js';
import type { LiveEngineConfig } from './live.engine.js';
import {
  LIVE_CLIENT_EVENTS,
  LIVE_SERVER_EVENTS,
  duelFinishedEventSchema,
  duelLobbyEventSchema,
  duelOpponentStatusEventSchema,
  duelProgressEventSchema,
  duelQuestionEventSchema,
  duelStateEventSchema,
} from './live.events.js';
import type {
  DuelErrorEvent,
  DuelLobbyEvent,
  DuelOpponentStatusEvent,
  DuelProgressEvent,
  DuelQuestionEvent,
  DuelStateEvent,
  SocketAck,
} from './live.events.js';
import { attachLiveDuelGateway } from './live.gateway.js';
import type { LiveDuelGateway } from './live.gateway.js';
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

const FORBIDDEN_ANSWER_KEYS = new Set([
  'correctIndex',
  'explanation',
  'acceptedAnswers',
  'answerKey',
  'correctOption',
]);

function assertNoAnswerKeys(payload: unknown): void {
  if (payload === null || typeof payload !== 'object') return;
  if (Array.isArray(payload)) {
    for (const item of payload) {
      assertNoAnswerKeys(item);
    }
    return;
  }
  for (const [key, value] of Object.entries(payload)) {
    expect(FORBIDDEN_ANSWER_KEYS.has(key), `Unexpected answer key leaked: ${key}`).toBe(false);
    assertNoAnswerKeys(value);
  }
}

async function makeAccessCookie(userId: string, now?: Date): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role: 'user' },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15, ...(now ? { now } : {}) },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

async function seedLiveBank(db: Database): Promise<void> {
  const topicA = await insertTopic(db, { id: 'live-int-const', sort: 1 });
  const topicB = await insertTopic(db, { id: 'live-int-labor', sort: 2 });

  const rows: (typeof questions.$inferInsert)[] = [];
  for (let i = 1; i <= 30; i += 1) {
    const id = `live_int_q_${String(i).padStart(2, '0')}`;
    rows.push({
      id,
      topicId: i % 2 === 0 ? topicA.id : topicB.id,
      type: 'mcq',
      bank: 'practice',
      text: { uz: `Integratsiya Savol ${i}` },
      options: [
        { uz: `Opt A (${id})` },
        { uz: `Opt B (${id})` },
        { uz: `Opt C (${id})` },
        { uz: `Opt D (${id})` },
      ],
      correctIndex: 1,
      explanation: { uz: `Izoh ${i}` },
      isActive: true,
    });
  }

  await db.insert(questions).values(rows).onConflictDoNothing();
}

function findCorrectChoice(question: DuelQuestionEvent): number {
  const idx = question.options.findIndex((o) => o.uz.startsWith('Opt B'));
  if (idx < 0) throw new Error('Expected Opt B in question options');
  return idx;
}

type IntegrationServer = {
  app: ReturnType<typeof buildTestApp>['app'];
  baseUrl: string;
  store: ReturnType<typeof createMemoryLiveStateStore>;
  gateway: LiveDuelGateway;
  timers: ReturnType<typeof createLiveTimers>;
  liveService: ReturnType<typeof createLiveDuelService>;
  advanceClock: (ms: number) => void;
  setClockMs: (ms: number) => void;
  getClockMs: () => number;
  connectSocket: (
    cookie: string,
    opts?: { origin?: string | undefined; skipOrigin?: boolean },
  ) => Promise<ClientSocket>;
  close: () => Promise<void>;
};

async function startIntegrationServer(
  options: {
    engineConfig?: LiveEngineConfig;
    controlledClock?: boolean;
    handshakeLimit?: number;
    maxSocketsPerUser?: number;
  } = {},
): Promise<IntegrationServer> {
  let clockOffsetMs = 0;
  let fixedClockMs: number | null = options.controlledClock ? Date.now() : null;
  const now = (): Date =>
    fixedClockMs !== null ? new Date(fixedClockMs) : new Date(Date.now() + clockOffsetMs);

  const logger = captureLogger().logger;
  const store = createMemoryLiveStateStore({ now });
  const timers = createLiveTimers({ now });
  const rewardsHook = createRewardsService({ redis: null, logger });
  const liveService = createLiveDuelService({
    db: t.db,
    liveStateStore: store,
    rewardsHook,
    logger,
    now,
  });

  const liveGatewayRef: { current?: LiveDuelGateway } = {};
  const { app } = buildTestApp({
    db: { ping: () => Promise.resolve(true), db: t.db },
    liveStateStore: store,
    now,
    onLiveDuelCreated: (s) => {
      liveGatewayRef.current?.onDuelCreated(s);
    },
    onLiveSeatJoined: async (s) => {
      await liveGatewayRef.current?.onSeatJoined(s);
    },
    onLiveDuelExpired: async (duelId, userIds) => {
      await liveGatewayRef.current?.onDuelExpired(duelId, userIds);
    },
  });

  const httpServer = createServer(app);
  const socketServer = createSocketServer({
    httpServer,
    env: { APP_URL: DEFAULT_APP_URL, JWT_ACCESS_SECRET: DEV_JWT_ACCESS_SECRET, TRUST_PROXY: 0 },
    redis: null,
    logger,
    db: t.db,
    now,
    handshakeLimit: options.handshakeLimit,
    maxSocketsPerUser: options.maxSocketsPerUser,
  });

  const gateway = attachLiveDuelGateway({
    io: socketServer.io,
    liveService,
    liveStateStore: store,
    timers,
    logger,
    loadActiveUser: socketServer.loadActiveUser,
    engineConfig: options.engineConfig ?? {
      countdownMs: 25,
      roundMs: 220,
      nextQuestionDelayMs: 8,
      reconnectWindowMs: 200,
    },
    now,
  });
  liveGatewayRef.current = gateway;

  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', resolve);
  });
  const port = (httpServer.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const close = async (): Promise<void> => {
    gateway.close();
    await socketServer.close();
    await new Promise<void>((resolve) => {
      httpServer.close(() => {
        resolve();
      });
    });
  };
  cleanups.push(close);

  const connectSocket = async (
    cookie: string,
    opts: { origin?: string | undefined; skipOrigin?: boolean } = {},
  ): Promise<ClientSocket> => {
    const extraHeaders: Record<string, string> = {};
    if (cookie) extraHeaders['cookie'] = cookie;
    if (!opts.skipOrigin) {
      extraHeaders['origin'] = opts.origin ?? DEFAULT_APP_URL;
    }

    const client = createClient(baseUrl, {
      path: SOCKET_IO_PATH,
      transports: ['websocket'],
      reconnection: false,
      extraHeaders,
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

  return {
    app,
    baseUrl,
    store,
    gateway,
    timers,
    liveService,
    advanceClock: (ms: number) => {
      if (fixedClockMs !== null) {
        fixedClockMs += ms;
      } else {
        clockOffsetMs += ms;
      }
    },
    setClockMs: (ms: number) => {
      fixedClockMs = ms;
    },
    getClockMs: () => now().getTime(),
    connectSocket,
    close,
  };
}

type CapturedSocketEvents = {
  lobbies: DuelLobbyEvent[];
  questions: { event: DuelQuestionEvent; receivedAtMs: number }[];
  progresses: { event: DuelProgressEvent; receivedAtMs: number }[];
  opponentStatuses: DuelOpponentStatusEvent[];
  states: DuelStateEvent[];
  finished: unknown[];
  errors: DuelErrorEvent[];
};

function attachEventSpy(socket: ClientSocket): CapturedSocketEvents {
  const captured: CapturedSocketEvents = {
    lobbies: [],
    questions: [],
    progresses: [],
    opponentStatuses: [],
    states: [],
    finished: [],
    errors: [],
  };

  for (const eventName of Object.values(LIVE_SERVER_EVENTS)) {
    socket.on(eventName, (payload: unknown) => {
      assertNoAnswerKeys(payload);
    });
  }

  socket.on(LIVE_SERVER_EVENTS.LOBBY, (payload: unknown) => {
    captured.lobbies.push(duelLobbyEventSchema.parse(payload));
  });
  socket.on(LIVE_SERVER_EVENTS.QUESTION, (payload: unknown) => {
    captured.questions.push({
      event: duelQuestionEventSchema.parse(payload),
      receivedAtMs: Date.now(),
    });
  });
  socket.on(LIVE_SERVER_EVENTS.PROGRESS, (payload: unknown) => {
    captured.progresses.push({
      event: duelProgressEventSchema.parse(payload),
      receivedAtMs: Date.now(),
    });
  });
  socket.on(LIVE_SERVER_EVENTS.OPPONENT_STATUS, (payload: unknown) => {
    captured.opponentStatuses.push(duelOpponentStatusEventSchema.parse(payload));
  });
  socket.on(LIVE_SERVER_EVENTS.STATE, (payload: unknown) => {
    captured.states.push(duelStateEventSchema.parse(payload));
  });
  socket.on(LIVE_SERVER_EVENTS.FINISHED, (payload: unknown) => {
    captured.finished.push(payload);
  });
  socket.on(LIVE_SERVER_EVENTS.ERROR, (payload: unknown) => {
    captured.errors.push(payload as DuelErrorEvent);
  });

  return captured;
}

describe('live duels full Socket.IO + Postgres integration', () => {
  it('plays all 25 rounds with fast round close, timeout close, zero leaked answer keys, REST attempt guards, and exact 007 rewards', async () => {
    await seedLiveBank(t.db);
    const u1 = await insertUser(t.db, { email: 'full25-1@example.uz', name: 'Full One' });
    const u2 = await insertUser(t.db, { email: 'full25-2@example.uz', name: 'Full Two' });

    const roundMs = 3_000;
    const latencyBudgetMs = 1_000;
    const srv = await startIntegrationServer({
      engineConfig: {
        countdownMs: 25,
        roundMs,
        nextQuestionDelayMs: 115,
        reconnectWindowMs: 200,
      },
    });

    const c1 = await makeAccessCookie(u1.id);
    const c2 = await makeAccessCookie(u2.id);

    const createRes = await request(srv.app)
      .post('/api/duels')
      .set('Cookie', c1)
      .send({ mode: 'live' });
    expect(createRes.status).toBe(201);
    const created = createDuelResponseSchema.parse(createRes.body);
    expect(created.attemptId).toBeNull();

    const joinRes = await request(srv.app)
      .post(`/api/duels/${created.slug}/join`)
      .set('Cookie', c2);
    expect(joinRes.status).toBe(200);
    expect(joinDuelResponseSchema.parse(joinRes.body)).toEqual({
      slug: created.slug,
      attemptId: null,
    });

    const s1 = await srv.connectSocket(c1);
    const s2 = await srv.connectSocket(c2);
    const e1 = attachEventSpy(s1);
    const e2 = attachEventSpy(s2);

    expect(await s1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: created.slug })).toEqual({
      ok: true,
    });
    expect(await s2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: created.slug })).toEqual({
      ok: true,
    });
    expect(await s1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {})).toEqual({ ok: true });
    expect(await s2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {})).toEqual({ ok: true });

    await vi.waitFor(() => {
      expect(e1.questions).toHaveLength(1);
      expect(e2.questions).toHaveLength(1);
    });

    const [duelRow] = await t.db.select().from(duels).where(eq(duels.slug, created.slug));
    expect(duelRow?.status).toBe('in_progress');
    const participants = await t.db
      .select()
      .from(duelParticipants)
      .where(eq(duelParticipants.duelId, duelRow!.id))
      .orderBy(asc(duelParticipants.seat));
    const seat1AttemptId = participants[0]!.attemptId!;
    const seat2AttemptId = participants[1]!.attemptId!;

    // Active live attempts return 403 on all REST attempt routes
    for (const [cookie, attemptId] of [
      [c1, seat1AttemptId],
      [c2, seat2AttemptId],
    ] as const) {
      expect(
        (await request(srv.app).get(`/api/attempts/${attemptId}`).set('Cookie', cookie)).status,
      ).toBe(403);
      expect(
        (
          await request(srv.app)
            .post(`/api/attempts/${attemptId}/answers`)
            .set('Cookie', cookie)
            .send({ position: 0, answer: { selectedIndex: 0 } })
        ).status,
      ).toBe(403);
      expect(
        (await request(srv.app).post(`/api/attempts/${attemptId}/finish`).set('Cookie', cookie))
          .status,
      ).toBe(403);
    }

    const timeoutRoundIndex = 12;
    for (let idx = 0; idx < DUEL_QUESTION_COUNT; idx += 1) {
      await vi.waitFor(
        () => {
          expect(e1.questions.length).toBeGreaterThanOrEqual(idx + 1);
        },
        { interval: 10, timeout: 3_000 },
      );
      const qEntry = e1.questions[idx]!;
      expect(qEntry.event.index).toBe(idx);
      expect(qEntry.event.total).toBe(DUEL_QUESTION_COUNT);

      if (idx === timeoutRoundIndex) {
        await vi.waitFor(
          () => {
            expect(
              e1.progresses.some((p) => p.event.questionIndex === idx && p.event.roundClosed),
            ).toBe(true);
          },
          { interval: 10, timeout: roundMs + 3_000 },
        );
        const closedProgress = e1.progresses.find(
          (p) => p.event.questionIndex === idx && p.event.roundClosed,
        )!;
        const timeoutDelta = closedProgress.receivedAtMs - qEntry.receivedAtMs;
        expect(timeoutDelta).toBeGreaterThanOrEqual(roundMs - 25);
        expect(timeoutDelta).toBeLessThanOrEqual(roundMs + latencyBudgetMs);
        continue;
      }

      const correctChoice = findCorrectChoice(qEntry.event);
      const wrongChoice = (correctChoice + 1) % 4;
      // Seat 1 gets 18 correct (0..11 = 12, 13..18 = 6; 19..24 = wrong)
      // Seat 2 gets 10 correct (0..9 = 10; 10..24 = wrong)
      const s1Choice = idx < 19 ? correctChoice : wrongChoice;
      const s2Choice = idx < 10 ? correctChoice : wrongChoice;

      expect(
        await s1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: idx, choice: s1Choice }),
      ).toEqual({ ok: true });
      expect(
        await s2.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: idx, choice: s2Choice }),
      ).toEqual({ ok: true });
      const secondAnsweredAt = Date.now();

      await vi.waitFor(
        () => {
          expect(
            e1.progresses.some((p) => p.event.questionIndex === idx && p.event.roundClosed),
          ).toBe(true);
        },
        { interval: 10, timeout: 3_000 },
      );
      const closedProgress = e1.progresses.find(
        (p) => p.event.questionIndex === idx && p.event.roundClosed,
      )!;
      expect(closedProgress.receivedAtMs - secondAnsweredAt).toBeLessThanOrEqual(latencyBudgetMs);
      expect(closedProgress.receivedAtMs - qEntry.receivedAtMs).toBeLessThan(
        roundMs - latencyBudgetMs,
      );
    }

    await vi.waitFor(() => {
      expect(e1.finished).toHaveLength(1);
      expect(e2.finished).toHaveLength(1);
    });

    expect(e1.questions).toHaveLength(DUEL_QUESTION_COUNT);
    expect(e2.questions).toHaveLength(DUEL_QUESTION_COUNT);

    const f1 = duelFinishedEventSchema.parse(e1.finished[0]);
    const f2 = duelFinishedEventSchema.parse(e2.finished[0]);
    expect(f1.reason).toBe('completed');
    expect(f1.winnerSeat).toBe(1);
    expect(f1.myAttemptId).toBe(seat1AttemptId);
    expect(f2.myAttemptId).toBe(seat2AttemptId);
    expect(f1.seats[0]).toMatchObject({ seat: 1, correctCount: 18, result: 'win' });
    expect(f1.seats[1]).toMatchObject({ seat: 2, correctCount: 10, result: 'lose' });

    // Timeout round (12) counted as wrong + unanswered in DB
    const s1Items = await t.db
      .select()
      .from(attemptItems)
      .where(eq(attemptItems.attemptId, seat1AttemptId))
      .orderBy(asc(attemptItems.position));
    expect(s1Items).toHaveLength(DUEL_QUESTION_COUNT);
    expect(s1Items[timeoutRoundIndex]?.answer).toBeNull();
    expect(s1Items[timeoutRoundIndex]?.isCorrect).toBe(false);

    // Exact 007 rewards paid once in same transaction
    const [dbU1] = await t.db.select().from(users).where(eq(users.id, u1.id));
    const [dbU2] = await t.db.select().from(users).where(eq(users.id, u2.id));
    expect(dbU1?.coins).toBe(18 * REWARD_PER_NEW);
    expect(dbU1?.xp).toBe(18 * REWARD_PER_NEW);
    expect(dbU1?.attemptsCount).toBe(1);
    expect(dbU2?.coins).toBe(10 * REWARD_PER_NEW);
    expect(dbU2?.xp).toBe(10 * REWARD_PER_NEW);
    expect(dbU2?.attemptsCount).toBe(1);

    const ledgerRows = await t.db.select().from(ledger);
    expect(ledgerRows).toHaveLength(2);

    // Finished attempt REST returns 200
    const finishedReviewRes = await request(srv.app)
      .get(`/api/attempts/${seat1AttemptId}`)
      .set('Cookie', c1);
    expect(finishedReviewRes.status).toBe(200);
    const parsedReview = attemptViewSchema.parse(finishedReviewRes.body);
    expect(parsedReview.status).toBe('finished');
    expect(parsedReview.correctCount).toBe(18);

    // Redis keys deleted after completion
    expect(await srv.store.get(duelRow!.id)).toBeNull();
    expect(await srv.store.getUserActiveDuel(u1.id)).toBeNull();
    expect(await srv.store.getUserActiveDuel(u2.id)).toBeNull();
  });

  it('breaks ties by lower total durationMs (20 correct vs 20 correct -> faster seat wins) and awards draw when equal', async () => {
    await seedLiveBank(t.db);
    const u1 = await insertUser(t.db, { email: 'tie-1@example.uz', name: 'Tie Slow' });
    const u2 = await insertUser(t.db, { email: 'tie-2@example.uz', name: 'Tie Fast' });

    // Subtest A: controlled clock lets seat 1 take more server ms than seat 2 on equal 20/25 score -> seat 2 wins
    const srvTie = await startIntegrationServer({
      controlledClock: true,
      engineConfig: {
        countdownMs: 15,
        roundMs: 5_000,
        nextQuestionDelayMs: 5,
        reconnectWindowMs: 200,
      },
    });
    const c1 = await makeAccessCookie(u1.id, new Date(srvTie.getClockMs()));
    const c2 = await makeAccessCookie(u2.id, new Date(srvTie.getClockMs()));

    const createdTie = createDuelResponseSchema.parse(
      (await request(srvTie.app).post('/api/duels').set('Cookie', c1).send({ mode: 'live' })).body,
    );
    await request(srvTie.app).post(`/api/duels/${createdTie.slug}/join`).set('Cookie', c2);

    const s1 = await srvTie.connectSocket(c1);
    const s2 = await srvTie.connectSocket(c2);
    const e1 = attachEventSpy(s1);
    await s1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: createdTie.slug });
    await s2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: createdTie.slug });
    await s1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await s2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});

    for (let idx = 0; idx < DUEL_QUESTION_COUNT; idx += 1) {
      await vi.waitFor(() => {
        expect(e1.questions.length).toBeGreaterThanOrEqual(idx + 1);
      });
      const q = e1.questions[idx]!.event;
      const correctChoice = findCorrectChoice(q);
      const wrongChoice = (correctChoice + 1) % 4;
      const choice = idx < 20 ? correctChoice : wrongChoice;

      // Seat 2 answers first at +100ms, Seat 1 answers at +300ms -> 200ms slower per round
      srvTie.advanceClock(100);
      await s2.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: idx, choice });
      srvTie.advanceClock(200);
      await s1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: idx, choice });
    }

    await vi.waitFor(() => {
      expect(e1.finished).toHaveLength(1);
    });
    const tieFinish = duelFinishedEventSchema.parse(e1.finished[0]);
    expect(tieFinish.winnerSeat).toBe(2);
    expect(tieFinish.seats[0]).toMatchObject({ seat: 1, correctCount: 20, result: 'lose' });
    expect(tieFinish.seats[1]).toMatchObject({ seat: 2, correctCount: 20, result: 'win' });
    expect(tieFinish.seats[0]!.durationMs).toBeGreaterThan(tieFinish.seats[1]!.durationMs);

    // Subtest B: equal correctCount (20) AND equal durationMs -> draw
    const createdDraw = createDuelResponseSchema.parse(
      (await request(srvTie.app).post('/api/duels').set('Cookie', c1).send({ mode: 'live' })).body,
    );
    await request(srvTie.app).post(`/api/duels/${createdDraw.slug}/join`).set('Cookie', c2);

    const d1 = await srvTie.connectSocket(c1);
    const d2 = await srvTie.connectSocket(c2);
    const de1 = attachEventSpy(d1);
    await d1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: createdDraw.slug });
    await d2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: createdDraw.slug });
    await d1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await d2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});

    for (let idx = 0; idx < DUEL_QUESTION_COUNT; idx += 1) {
      await vi.waitFor(() => {
        expect(de1.questions.length).toBeGreaterThanOrEqual(idx + 1);
      });
      const q = de1.questions[idx]!.event;
      const correctChoice = findCorrectChoice(q);
      const wrongChoice = (correctChoice + 1) % 4;
      const choice = idx < 20 ? correctChoice : wrongChoice;

      srvTie.advanceClock(150);
      await Promise.all([
        d1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: idx, choice }),
        d2.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: idx, choice }),
      ]);
    }

    await vi.waitFor(() => {
      expect(de1.finished).toHaveLength(1);
    });
    const drawFinish = duelFinishedEventSchema.parse(de1.finished[0]);
    expect(drawFinish.winnerSeat).toBeNull();
    expect(drawFinish.seats[0]?.durationMs).toBe(drawFinish.seats[1]?.durationMs);
    expect(drawFinish.seats[0]).toMatchObject({ seat: 1, correctCount: 20, result: 'draw' });
    expect(drawFinish.seats[1]).toMatchObject({ seat: 2, correctCount: 20, result: 'draw' });

    const [drawDuelRow] = await t.db.select().from(duels).where(eq(duels.slug, createdDraw.slug));
    expect(drawDuelRow?.status).toBe('finished');
    expect(drawDuelRow?.winnerId).toBeNull();
  });

  it('handles lobby disconnect ready-reset, reconnect restore, duel:leave forfeit, reconnect timeout forfeit, and both-absent abandon', async () => {
    await seedLiveBank(t.db);
    const u1 = await insertUser(t.db, { email: 'rec-1@example.uz', name: 'Rec One' });
    const u2 = await insertUser(t.db, { email: 'rec-2@example.uz', name: 'Rec Two' });

    const srv = await startIntegrationServer({
      engineConfig: {
        countdownMs: 20,
        roundMs: 5_000,
        nextQuestionDelayMs: 8,
        reconnectWindowMs: 1_000,
      },
    });
    const finalizeWait = { interval: 10, timeout: 5_000 };
    const c1 = await makeAccessCookie(u1.id);
    const c2 = await makeAccessCookie(u2.id);

    // 1. Lobby disconnect clears ready only + reconnect within window + duel:leave forfeits
    const d1 = createDuelResponseSchema.parse(
      (await request(srv.app).post('/api/duels').set('Cookie', c1).send({ mode: 'live' })).body,
    );
    await request(srv.app).post(`/api/duels/${d1.slug}/join`).set('Cookie', c2);

    const s1 = await srv.connectSocket(c1);
    const s2 = await srv.connectSocket(c2);
    attachEventSpy(s1);
    const e2 = attachEventSpy(s2);

    expect(await s1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: d1.slug })).toEqual({ ok: true });
    expect(await s2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: d1.slug })).toEqual({ ok: true });
    expect(await s1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {})).toEqual({ ok: true });

    await vi.waitFor(() => {
      const latest = e2.lobbies.at(-1);
      expect(latest?.seats.find((s) => s.seat === 1)?.ready).toBe(true);
    });

    s1.disconnect();
    await vi.waitFor(() => {
      const latest = e2.lobbies.at(-1);
      expect(latest?.seats.find((s) => s.seat === 1)?.ready).toBe(false);
      expect(latest?.seats.find((s) => s.seat === 1)?.connected).toBe(false);
    });
    const d1ViewStillWaiting = duelViewResponseSchema.parse(
      (await request(srv.app).get(`/api/duels/${d1.slug}`).set('Cookie', c2)).body,
    );
    expect(d1ViewStillWaiting.status).toBe('waiting');

    const s1Re = await srv.connectSocket(c1);
    const e1Re = attachEventSpy(s1Re);
    await s1Re.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: d1.slug });
    await s1Re.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await s2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});

    await vi.waitFor(() => {
      expect(e1Re.questions).toHaveLength(1);
    });
    // Seat 1 answers q0 correctly -> score becomes 1
    await s1Re.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, {
      questionIndex: 0,
      choice: findCorrectChoice(e1Re.questions[0]!.event),
    });

    // Disconnect seat 2 during active round, then reconnect within the window
    s2.disconnect();
    await vi.waitFor(
      () => {
        expect(e1Re.opponentStatuses.some((o) => !o.connected)).toBe(true);
      },
      { interval: 10, timeout: 2_000 },
    );

    const s2Re = await srv.connectSocket(c2);
    const e2Re = attachEventSpy(s2Re);
    expect(await s2Re.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: d1.slug })).toEqual({
      ok: true,
    });

    await vi.waitFor(() => {
      expect(e2Re.states).toHaveLength(1);
      expect(e1Re.opponentStatuses.some((o) => o.connected)).toBe(true);
    });
    const restored = e2Re.states[0]!;
    expect(restored.phase).toBe('question');
    expect(restored.question?.index).toBe(0);
    expect(restored.seats.find((s) => s.seat === 1)?.score).toBe(1);

    // duel:leave forfeits immediately
    expect(await s2Re.emitWithAck(LIVE_CLIENT_EVENTS.LEAVE, {})).toEqual({ ok: true });
    await vi.waitFor(() => {
      expect(e1Re.finished).toHaveLength(1);
      expect(e2Re.finished).toHaveLength(1);
    });
    const leaveFin = duelFinishedEventSchema.parse(e1Re.finished[0]);
    expect(leaveFin.reason).toBe('forfeit');
    expect(leaveFin.forfeitSeat).toBe(2);
    expect(leaveFin.winnerSeat).toBe(1);

    // 2. Disconnect past reconnectWindowMs -> forfeit
    const d2 = createDuelResponseSchema.parse(
      (await request(srv.app).post('/api/duels').set('Cookie', c1).send({ mode: 'live' })).body,
    );
    await request(srv.app).post(`/api/duels/${d2.slug}/join`).set('Cookie', c2);
    const p1 = await srv.connectSocket(c1);
    const p2 = await srv.connectSocket(c2);
    const pe1 = attachEventSpy(p1);
    await p1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: d2.slug });
    await p2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: d2.slug });
    await p1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await p2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await vi.waitFor(() => {
      expect(pe1.questions).toHaveLength(1);
    });

    p2.disconnect();
    await vi.waitFor(() => {
      expect(pe1.finished).toHaveLength(1);
    }, finalizeWait);
    const timeoutForfeit = duelFinishedEventSchema.parse(pe1.finished[0]);
    expect(timeoutForfeit.reason).toBe('forfeit');
    expect(timeoutForfeit.forfeitSeat).toBe(2);
    expect(timeoutForfeit.winnerSeat).toBe(1);

    // 3. Both absent past reconnectWindowMs -> abandoned
    const d3 = createDuelResponseSchema.parse(
      (await request(srv.app).post('/api/duels').set('Cookie', c1).send({ mode: 'live' })).body,
    );
    await request(srv.app).post(`/api/duels/${d3.slug}/join`).set('Cookie', c2);
    const b1 = await srv.connectSocket(c1);
    const b2 = await srv.connectSocket(c2);
    const be1 = attachEventSpy(b1);
    await b1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: d3.slug });
    await b2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: d3.slug });
    await b1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await b2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await vi.waitFor(() => {
      expect(be1.questions).toHaveLength(1);
    });

    b1.disconnect();
    b2.disconnect();
    await vi.waitFor(async () => {
      const [row] = await t.db.select().from(duels).where(eq(duels.slug, d3.slug));
      expect(row?.status).toBe('abandoned');
    }, finalizeWait);
    const [abRow] = await t.db.select().from(duels).where(eq(duels.slug, d3.slug));
    expect(abRow?.winnerId).toBeNull();
    expect(await srv.store.get(abRow!.id)).toBeNull();
    expect(await srv.store.getUserActiveDuel(u1.id)).toBeNull();
    expect(await srv.store.getUserActiveDuel(u2.id)).toBeNull();
  });

  it('expires waiting duels with Redis cleanup and recovers in-progress duels on boot restart', async () => {
    await seedLiveBank(t.db);
    const u1 = await insertUser(t.db, { email: 'exp-boot-1@example.uz', name: 'Exp One' });
    const u2 = await insertUser(t.db, { email: 'exp-boot-2@example.uz', name: 'Exp Two' });

    const srv = await startIntegrationServer({
      engineConfig: {
        countdownMs: 15,
        roundMs: 500,
        nextQuestionDelayMs: 8,
        reconnectWindowMs: 200,
      },
    });
    const c1 = await makeAccessCookie(u1.id);
    const c2 = await makeAccessCookie(u2.id);

    // 1. Waiting expiry via real expiry timer -> GONE error + DB expired + Redis key deleted
    const expDuel = createDuelResponseSchema.parse(
      (await request(srv.app).post('/api/duels').set('Cookie', c1).send({ mode: 'live' })).body,
    );
    const [expRow] = await t.db.select().from(duels).where(eq(duels.slug, expDuel.slug));
    const sExp = await srv.connectSocket(c1);
    const eExp = attachEventSpy(sExp);
    await sExp.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: expDuel.slug });

    const soonExpiry = new Date(Date.now() + 45);
    await t.db.update(duels).set({ expiresAt: soonExpiry }).where(eq(duels.id, expRow!.id));
    const curState = (await srv.store.get(expRow!.id))!;
    const updatedState = { ...curState, expiresAtMs: soonExpiry.getTime() };
    await srv.store.set(updatedState);
    srv.gateway.onDuelCreated(updatedState);

    await vi.waitFor(() => {
      expect(eExp.errors.some((err) => err.code === 'GONE')).toBe(true);
    });
    const [afterExpRow] = await t.db.select().from(duels).where(eq(duels.id, expRow!.id));
    expect(afterExpRow?.status).toBe('expired');
    expect(await srv.store.get(expRow!.id)).toBeNull();
    expect(await srv.store.getUserActiveDuel(u1.id)).toBeNull();

    // 2. Boot recovery: start live duel in_progress with 1 answered question, restart gateway, call recoverOnBoot()
    const bootDuel = createDuelResponseSchema.parse(
      (await request(srv.app).post('/api/duels').set('Cookie', c1).send({ mode: 'live' })).body,
    );
    await request(srv.app).post(`/api/duels/${bootDuel.slug}/join`).set('Cookie', c2);
    const b1 = await srv.connectSocket(c1);
    const b2 = await srv.connectSocket(c2);
    const be1 = attachEventSpy(b1);
    await b1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: bootDuel.slug });
    await b2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: bootDuel.slug });
    await b1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await b2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await vi.waitFor(() => {
      expect(be1.questions).toHaveLength(1);
    });
    await b1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, {
      questionIndex: 0,
      choice: findCorrectChoice(be1.questions[0]!.event),
    });
    b1.disconnect();
    b2.disconnect();
    await srv.close();

    // New server process recovers on boot
    const srv2 = await startIntegrationServer();
    await srv2.gateway.recoverOnBoot();

    const [recoveredRow] = await t.db.select().from(duels).where(eq(duels.slug, bootDuel.slug));
    expect(recoveredRow?.status).toBe('abandoned');
    expect(recoveredRow?.winnerId).toBeNull();
    const [settledU1] = await t.db.select().from(users).where(eq(users.id, u1.id));
    expect(settledU1?.coins).toBe(REWARD_PER_NEW);
  });

  it('rejects auth/origin/seated/payload/index/double/late/rate-limit/socket-limit/ip-limit/2-duel/redis-down abuse', async () => {
    await seedLiveBank(t.db);
    const u1 = await insertUser(t.db, { email: 'sec-1@example.uz', name: 'Sec One' });
    const u2 = await insertUser(t.db, { email: 'sec-2@example.uz', name: 'Sec Two' });
    const u3 = await insertUser(t.db, { email: 'sec-3@example.uz', name: 'Sec Three' });
    const blocked = await insertUser(t.db, {
      email: 'sec-blocked@example.uz',
      name: 'Blocked User',
      blockedAt: new Date(),
    });

    const srv = await startIntegrationServer({
      controlledClock: true,
      engineConfig: {
        countdownMs: 20,
        roundMs: 60_000,
        nextQuestionDelayMs: 10,
        reconnectWindowMs: 200,
      },
    });
    const baseNow = new Date(srv.getClockMs());
    const c1 = await makeAccessCookie(u1.id, baseNow);
    const c2 = await makeAccessCookie(u2.id, baseNow);
    const c3 = await makeAccessCookie(u3.id, baseNow);
    const cBlocked = await makeAccessCookie(blocked.id, baseNow);

    // Unauthenticated handshake, blocked user, missing/wrong Origin
    await expect(srv.connectSocket('')).rejects.toThrow();
    await expect(srv.connectSocket(`${ACCESS_COOKIE_NAME}=bad.jwt.token`)).rejects.toThrow();
    await expect(srv.connectSocket(cBlocked)).rejects.toThrow();
    await expect(srv.connectSocket(c1, { skipOrigin: true })).rejects.toThrow();
    await expect(srv.connectSocket(c1, { origin: 'https://evil.uz' })).rejects.toThrow();

    // 4th socket per user rejected
    const u3Sock1 = await srv.connectSocket(c3);
    const u3Sock2 = await srv.connectSocket(c3);
    const u3Sock3 = await srv.connectSocket(c3);
    let fourthErr: unknown;
    try {
      await srv.connectSocket(c3);
    } catch (err) {
      fourthErr = (err as Error & { data?: unknown }).data;
    }
    expect(fourthErr).toEqual({ code: 'TOO_MANY_CONNECTIONS' });
    u3Sock1.disconnect();
    u3Sock2.disconnect();
    u3Sock3.disconnect();

    // Create duel 1 and join with u2; 2nd active live duel by u1 -> 409; join another duel by u1 -> 409
    const duel1 = createDuelResponseSchema.parse(
      (await request(srv.app).post('/api/duels').set('Cookie', c1).send({ mode: 'live' })).body,
    );
    const secondActiveCreate = await request(srv.app)
      .post('/api/duels')
      .set('Cookie', c1)
      .send({ mode: 'live' });
    expect(secondActiveCreate.status).toBe(409);
    expect(errorBody(secondActiveCreate).error.code).toBe('DUEL_ALREADY_ACTIVE');

    const duelByU3 = createDuelResponseSchema.parse(
      (await request(srv.app).post('/api/duels').set('Cookie', c3).send({ mode: 'live' })).body,
    );
    const secondActiveJoin = await request(srv.app)
      .post(`/api/duels/${duelByU3.slug}/join`)
      .set('Cookie', c1);
    expect(secondActiveJoin.status).toBe(409);
    expect(errorBody(secondActiveJoin).error.code).toBe('DUEL_ALREADY_ACTIVE');

    await request(srv.app).post(`/api/duels/${duel1.slug}/join`).set('Cookie', c2);

    // Non-seated 3rd user -> 403 FORBIDDEN + disconnect
    const outsider = await srv.connectSocket(c3);
    const outsiderDisconnected = new Promise<void>((resolve) => {
      outsider.once('disconnect', () => {
        resolve();
      });
    });
    const outsiderAck = (await outsider.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: duel1.slug,
    })) as SocketAck;
    expect(outsiderAck.ok).toBe(false);
    if (!outsiderAck.ok) expect(outsiderAck.error.code).toBe('FORBIDDEN');
    await outsiderDisconnected;

    // Connect s1 and s2, test invalid payloads -> VALIDATION_ERROR ack + unchanged state
    const s1 = await srv.connectSocket(c1);
    const s2 = await srv.connectSocket(c2);
    const e1 = attachEventSpy(s1);

    const [duel1Row] = await t.db.select().from(duels).where(eq(duels.slug, duel1.slug));
    const beforeInvalid = await srv.store.get(duel1Row!.id);

    for (const [ev, payload] of [
      [LIVE_CLIENT_EVENTS.JOIN, { slug: duel1.slug, unknownField: 1 }],
      [LIVE_CLIENT_EVENTS.JOIN, { slug: 'a' }],
      [LIVE_CLIENT_EVENTS.READY, { unknownField: 1 }],
      [LIVE_CLIENT_EVENTS.LEAVE, { unknownField: 1 }],
    ] as const) {
      const ack = (await s1.emitWithAck(ev, payload)) as SocketAck;
      expect(ack.ok).toBe(false);
      if (!ack.ok) expect(ack.error.code).toBe('VALIDATION_ERROR');
    }
    expect(await srv.store.get(duel1Row!.id)).toEqual(beforeInvalid);

    await s1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: duel1.slug });
    await s2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: duel1.slug });
    await s1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await s2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});

    await vi.waitFor(() => {
      expect(e1.questions).toHaveLength(1);
    });

    srv.advanceClock(1_100);

    // Invalid answer payloads -> VALIDATION_ERROR
    for (const badAns of [
      { questionIndex: -1, choice: 0 },
      { questionIndex: 25, choice: 0 },
      { questionIndex: 0, choice: 4 },
      { questionIndex: 0, choice: 0, extra: true },
    ]) {
      const ack = (await s1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, badAns)) as SocketAck;
      expect(ack.ok).toBe(false);
      if (!ack.ok) expect(ack.error.code).toBe('VALIDATION_ERROR');
    }

    srv.advanceClock(1_100);

    // Future index (questionIndex 1 while at 0)
    const futureAck = (await s1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, {
      questionIndex: 1,
      choice: 0,
    })) as SocketAck;
    expect(futureAck.ok).toBe(false);
    if (!futureAck.ok) expect(futureAck.error.code).toBe('VALIDATION_ERROR');

    // Valid answer on q0, then double answer on q0 -> ALREADY_ANSWERED
    expect(
      await s1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 0, choice: 1 }),
    ).toEqual({ ok: true });
    const doubleAck = (await s1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, {
      questionIndex: 0,
      choice: 2,
    })) as SocketAck;
    expect(doubleAck.ok).toBe(false);
    if (!doubleAck.ok) expect(doubleAck.error.code).toBe('ALREADY_ANSWERED');

    // Complete q0 -> advance to q1
    expect(
      await s2.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 0, choice: 0 }),
    ).toEqual({ ok: true });
    await vi.waitFor(() => {
      expect(e1.questions).toHaveLength(2);
    });

    srv.advanceClock(1_100);

    // Past index (questionIndex 0 while at 1)
    const pastAck = (await s1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, {
      questionIndex: 0,
      choice: 0,
    })) as SocketAck;
    expect(pastAck.ok).toBe(false);
    if (!pastAck.ok) expect(pastAck.error.code).toBe('VALIDATION_ERROR');

    // Late answer after endsAt (advance controlled clock past roundEndsAtMs before timer fires)
    srv.advanceClock(65_000);
    const lateAck = (await s1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, {
      questionIndex: 1,
      choice: 1,
    })) as SocketAck;
    expect(lateAck.ok).toBe(false);
    if (!lateAck.ok) expect(lateAck.error.code).toBe('ROUND_EXPIRED');

    // 50 events/s across 3 rate-limit windows -> RATE_LIMITED + 3-window disconnect
    const spamSock = await srv.connectSocket(c2);
    const spamErrors: DuelErrorEvent[] = [];
    spamSock.on(LIVE_SERVER_EVENTS.ERROR, (err: DuelErrorEvent) => {
      spamErrors.push(err);
    });
    const spamDisconnected = new Promise<void>((resolve) => {
      spamSock.once('disconnect', () => {
        resolve();
      });
    });

    for (let windowIdx = 0; windowIdx < 3; windowIdx += 1) {
      if (windowIdx > 0) {
        srv.advanceClock(1_100);
      }
      for (let i = 0; i < 17; i += 1) {
        spamSock.emit(LIVE_CLIENT_EVENTS.READY, {});
      }
      await new Promise((r) => setTimeout(r, 20));
    }
    await spamDisconnected;
    expect(spamErrors.some((err) => err.code === 'RATE_LIMITED')).toBe(true);

    // Redis down -> REST 503 LIVE_UNAVAILABLE + socket LIVE_UNAVAILABLE
    vi.spyOn(srv.store, 'isAvailable').mockReturnValue(false);
    const unavailRest = await request(srv.app)
      .post('/api/duels')
      .set('Cookie', c3)
      .send({ mode: 'live' });
    expect(unavailRest.status, JSON.stringify(unavailRest.body)).toBe(503);
    expect(errorBody(unavailRest).error.code).toBe('LIVE_UNAVAILABLE');

    const unavailSockAck = (await s1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: duel1.slug,
    })) as SocketAck;
    expect(unavailSockAck.ok).toBe(false);
    if (!unavailSockAck.ok) expect(unavailSockAck.error.code).toBe('LIVE_UNAVAILABLE');

    // > 20 handshakes/min IP rejected on dedicated socket server
    const ipSrv = await startIntegrationServer({ handshakeLimit: 20 });
    for (let i = 0; i < 20; i += 1) {
      const res = await fetch(`${ipSrv.baseUrl}${SOCKET_IO_PATH}/?EIO=4&transport=polling`, {
        headers: { origin: DEFAULT_APP_URL },
      });
      expect(res.status).toBe(200);
    }
    const overIpRes = await fetch(`${ipSrv.baseUrl}${SOCKET_IO_PATH}/?EIO=4&transport=polling`, {
      headers: { origin: DEFAULT_APP_URL },
    });
    expect(overIpRes.status).toBe(403);
  });
});
