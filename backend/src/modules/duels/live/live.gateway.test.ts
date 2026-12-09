import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as createClient } from 'socket.io-client';
import type { Socket as ClientSocket } from 'socket.io-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { captureLogger } from '../../../../tests/helpers/capture-logger.js';
import type { AuthUser } from '../../../core/auth/active-user.js';
import { signAccessToken } from '../../../core/auth/tokens.js';
import { ACCESS_COOKIE_NAME } from '../../../core/config/constants.js';
import { SOCKET_IO_PATH } from '../../../core/config/duels.js';
import type { Duel } from '../../../core/db/schema/activity.js';
import { createSocketServer } from '../../../core/realtime/socket-server.js';
import { createInitialLiveState, reduceLiveEvent } from './live.engine.js';
import type { LiveEngineConfig, LiveQuestionSnapshot } from './live.engine.js';
import {
  LIVE_CLIENT_EVENTS,
  LIVE_SERVER_EVENTS,
  duelCountdownEventSchema,
  duelFinishedEventSchema,
  duelLobbyEventSchema,
  duelOpponentStatusEventSchema,
  duelProgressEventSchema,
  duelQuestionEventSchema,
  duelStateEventSchema,
} from './live.events.js';
import type { SocketAck } from './live.events.js';
import { attachLiveDuelGateway } from './live.gateway.js';
import type { LiveDuelService } from './live.service.js';
import { createMemoryLiveStateStore } from './live.state.js';
import { createLiveTimers } from './live.timers.js';

const SECRET = 'test-live-gateway-secret-at-least-32!';
const APP_URL = 'https://myhuquqpro.uz';

function makeUser(name: string): AuthUser {
  return {
    id: randomUUID(),
    email: `${name.toLowerCase()}@example.uz`,
    name,
    role: 'user',
    isOwner: false,
    locale: 'uz',
    proUntil: null,
    coins: 0,
    xp: 0,
    attemptsCount: 0,
    bestPercent: null,
    bestGrade: null,
  };
}

function makeQuestions(count = 3): LiveQuestionSnapshot[] {
  return Array.from({ length: count }, (_, i) => ({
    questionId: `q_${i + 1}`,
    topicName: { uz: `Mavzu ${i + 1}` },
    scenarioText: null,
    text: { uz: `Savol ${i + 1}` },
    options: [
      { uz: `Opt 0 (${i})` },
      { uz: `Opt 1 (${i})` },
      { uz: `Opt 2 (${i})` },
      { uz: `Opt 3 (${i})` },
    ],
    correctIndex: i % 4,
  }));
}

type Rig = {
  baseUrl: string;
  duel: Duel;
  users: { u1: AuthUser; u2: AuthUser; outsider: AuthUser };
  attemptIds: { a1: string; a2: string };
  stateStore: ReturnType<typeof createMemoryLiveStateStore>;
  timers: ReturnType<typeof createLiveTimers>;
  gateway: ReturnType<typeof attachLiveDuelGateway>;
  liveService: LiveDuelService;
  recordedAnswers: { attemptId: string; position: number; choice: number; isCorrect: boolean }[];
  finalizedCalls: unknown[];
  clients: ClientSocket[];
  advanceTime: (ms: number) => void;
  closeAll: () => Promise<void>;
};

const rigs: Rig[] = [];

afterEach(async () => {
  for (const rig of rigs.splice(0)) {
    await rig.closeAll();
  }
});

async function setupRig(
  options: {
    questionCount?: number;
    engineConfig?: LiveEngineConfig;
    duelOverrides?: Partial<Duel>;
    seat2Joined?: boolean;
  } = {},
): Promise<Rig> {
  let nowMs = 1_000_000;
  const u1 = makeUser('Alice');
  const u2 = makeUser('Bob');
  const outsider = makeUser('Outsider');
  const usersMap = new Map<string, AuthUser>([
    [u1.id, u1],
    [u2.id, u2],
    [outsider.id, outsider],
  ]);

  const duelId = randomUUID();
  const slug = 'LiveSlug99';
  const a1 = randomUUID();
  const a2 = randomUUID();
  const questions = makeQuestions(options.questionCount ?? 3);

  const duel: Duel = {
    id: duelId,
    slug,
    mode: 'live',
    status: 'waiting',
    creatorId: u1.id,
    questionIds: questions.map((q) => q.questionId),
    optionOrders: questions.map(() => [0, 1, 2, 3]),
    secondsPerQuestion: 30,
    createdAt: new Date(nowMs),
    expiresAt: new Date(nowMs + 15 * 60_000),
    finishedAt: null,
    winnerId: null,
    ...options.duelOverrides,
  };

  let initialState = createInitialLiveState({
    duelId: duel.id,
    slug: duel.slug,
    creatorId: u1.id,
    creatorName: u1.name,
    questions,
    createdAtMs: duel.createdAt.getTime(),
    expiresAtMs: duel.expiresAt.getTime(),
  });
  if (options.seat2Joined ?? true) {
    initialState = reduceLiveEvent(initialState, {
      type: 'seat_joined',
      userId: u2.id,
      name: u2.name,
      nowMs,
    }).state;
  }

  const stateStore = createMemoryLiveStateStore({ now: () => new Date(nowMs) });
  await stateStore.set(initialState);
  await stateStore.claimUserActiveDuel(u1.id, duel.id);
  if (options.seat2Joined ?? true) {
    await stateStore.claimUserActiveDuel(u2.id, duel.id);
  }

  const recordedAnswers: Rig['recordedAnswers'] = [];
  const finalizedCalls: unknown[] = [];

  const liveService: LiveDuelService = {
    createAttemptsForLiveDuel: vi.fn().mockImplementation(() => {
      duel.status = 'in_progress';
      return Promise.resolve({ seat1AttemptId: a1, seat2AttemptId: a2 });
    }),
    recordLiveAnswer: vi.fn().mockImplementation((input: Rig['recordedAnswers'][number]) => {
      recordedAnswers.push(input);
      return Promise.resolve(true);
    }),
    finalizeLiveDuel: vi
      .fn()
      .mockImplementation(async (input: { status: 'finished' | 'abandoned' }) => {
        duel.status = input.status;
        finalizedCalls.push(input);
        await stateStore.delete(duel.id);
        await stateStore.releaseUserActiveDuel(u1.id, duel.id);
        await stateStore.releaseUserActiveDuel(u2.id, duel.id);
        return { finalized: true, userIds: [u1.id, u2.id] };
      }),
    expireWaitingLiveDuel: vi.fn().mockImplementation(async () => {
      duel.status = 'expired';
      await stateStore.delete(duel.id);
      await stateStore.releaseUserActiveDuel(u1.id, duel.id);
      await stateStore.releaseUserActiveDuel(u2.id, duel.id);
      return { expired: true, userIds: [u1.id, u2.id] };
    }),
    abandonWaitingLiveDuel: vi.fn().mockResolvedValue({ abandoned: true, userIds: [u1.id, u2.id] }),
    loadDuelJoinContext: vi.fn().mockImplementation((requestedSlug: string) => {
      if (requestedSlug !== duel.slug) return Promise.resolve(null);
      const participants = [
        {
          participant: {
            duelId: duel.id,
            seat: 1,
            userId: u1.id,
            attemptId: duel.status === 'in_progress' || duel.status === 'finished' ? a1 : null,
            correctCount: null,
            durationMs: null,
            result: null,
          },
          userName: u1.name,
        },
      ];
      if (options.seat2Joined ?? true) {
        participants.push({
          participant: {
            duelId: duel.id,
            seat: 2,
            userId: u2.id,
            attemptId: duel.status === 'in_progress' || duel.status === 'finished' ? a2 : null,
            correctCount: null,
            durationMs: null,
            result: null,
          },
          userName: u2.name,
        });
      }
      return Promise.resolve({ duel, participants });
    }),
    loadOrRebuildWaitingLiveState: vi.fn().mockResolvedValue(initialState),
    buildTerminalFinishedEvent: vi.fn().mockResolvedValue({
      slug: duel.slug,
      status: 'finished',
      reason: 'completed',
      winnerSeat: 1,
      forfeitSeat: null,
      finishedAt: new Date(nowMs).toISOString(),
      myAttemptId: a1,
      seats: [
        { seat: 1, name: u1.name, correctCount: 1, durationMs: 1000, result: 'win' },
        { seat: 2, name: u2.name, correctCount: 0, durationMs: 2000, result: 'lose' },
      ],
    }),
    recoverInProgressLiveDuelsOnBoot: vi.fn().mockResolvedValue({
      abandonedCount: 0,
      expiredCount: 0,
      survivingWaiting: [],
    }),
  };

  const httpServer = createServer((_req, res) => {
    res.statusCode = 404;
    res.end();
  });
  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', resolve);
  });
  const port = (httpServer.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const logger = captureLogger().logger;

  const socketServer = createSocketServer({
    httpServer,
    env: { APP_URL, JWT_ACCESS_SECRET: SECRET, TRUST_PROXY: 0 },
    redis: null,
    logger,
    loadActiveUser: (id) => Promise.resolve(usersMap.get(id)),
    now: () => new Date(nowMs),
  });

  const timers = createLiveTimers({ now: () => new Date(nowMs) });
  const gateway = attachLiveDuelGateway({
    io: socketServer.io,
    liveService,
    liveStateStore: stateStore,
    timers,
    logger,
    engineConfig: options.engineConfig ?? {
      countdownMs: 30,
      roundMs: 120,
      nextQuestionDelayMs: 20,
      reconnectWindowMs: 80,
    },
    now: () => new Date(nowMs),
  });

  const clients: ClientSocket[] = [];
  const rig: Rig = {
    baseUrl,
    duel,
    users: { u1, u2, outsider },
    attemptIds: { a1, a2 },
    stateStore,
    timers,
    gateway,
    liveService,
    recordedAnswers,
    finalizedCalls,
    clients,
    advanceTime: (ms) => {
      nowMs += ms;
    },
    closeAll: async () => {
      for (const c of clients) c.disconnect();
      gateway.close();
      await socketServer.close();
      await new Promise<void>((resolve) => {
        httpServer.close(() => {
          resolve();
        });
      });
    },
  };
  rigs.push(rig);
  return rig;
}

async function connectUser(rig: Rig, user: AuthUser): Promise<ClientSocket> {
  const token = await signAccessToken({ sub: user.id, role: user.role }, { secret: SECRET });
  const client = createClient(rig.baseUrl, {
    path: SOCKET_IO_PATH,
    transports: ['websocket'],
    reconnection: false,
    extraHeaders: {
      origin: APP_URL,
      cookie: `${ACCESS_COOKIE_NAME}=${token}`,
    },
  });
  rig.clients.push(client);
  await new Promise<void>((resolve, reject) => {
    client.once('connect', () => {
      resolve();
    });
    client.once('connect_error', (err) => {
      reject(err);
    });
  });
  return client;
}

function captureAllEvents(client: ClientSocket) {
  const events: { name: string; payload: unknown }[] = [];
  for (const name of Object.values(LIVE_SERVER_EVENTS)) {
    client.on(name, (payload: unknown) => {
      events.push({ name, payload });
      const raw = JSON.stringify(payload);
      expect(raw).not.toContain('correctIndex');
      expect(raw).not.toContain('explanation');
      expect(raw).not.toContain('acceptedAnswers');
    });
  }
  return events;
}

describe('attachLiveDuelGateway (unit + Socket.IO)', () => {
  it('runs a full multi-round duel over Socket.IO with strict schemas and zero leaked keys', async () => {
    const rig = await setupRig({ questionCount: 2 });
    const c1 = await connectUser(rig, rig.users.u1);
    const c2 = await connectUser(rig, rig.users.u2);
    const e1 = captureAllEvents(c1);
    const e2 = captureAllEvents(c2);

    const badJoinAck = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: rig.duel.slug,
      cheat: true,
    })) as SocketAck;
    expect(badJoinAck.ok).toBe(false);
    if (!badJoinAck.ok) expect(badJoinAck.error.code).toBe('VALIDATION_ERROR');

    expect(await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug })).toEqual({
      ok: true,
    });
    expect(await c2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug })).toEqual({
      ok: true,
    });

    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.LOBBY)).toBe(true);
    });
    const lobbySample = e1.find((e) => e.name === LIVE_SERVER_EVENTS.LOBBY)!.payload;
    expect(duelLobbyEventSchema.safeParse(lobbySample).success).toBe(true);

    expect(await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY)).toEqual({ ok: true });
    expect(await c2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {})).toEqual({ ok: true });

    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.COUNTDOWN)).toBe(true);
    });
    const countdownPayload = e1.find((e) => e.name === LIVE_SERVER_EVENTS.COUNTDOWN)!.payload;
    expect(duelCountdownEventSchema.safeParse(countdownPayload).success).toBe(true);

    rig.advanceTime(35);
    await vi.waitFor(() => {
      expect(e1.filter((e) => e.name === LIVE_SERVER_EVENTS.QUESTION)).toHaveLength(1);
      expect(e2.filter((e) => e.name === LIVE_SERVER_EVENTS.QUESTION)).toHaveLength(1);
    });
    const q0 = e1.find((e) => e.name === LIVE_SERVER_EVENTS.QUESTION)!.payload;
    expect(duelQuestionEventSchema.safeParse(q0).success).toBe(true);

    const badAnswerAck = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, {
      questionIndex: 25,
      choice: 0,
    })) as SocketAck;
    expect(badAnswerAck.ok).toBe(false);
    if (!badAnswerAck.ok) expect(badAnswerAck.error.code).toBe('VALIDATION_ERROR');

    const futureAnswerAck = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, {
      questionIndex: 1,
      choice: 0,
    })) as SocketAck;
    expect(futureAnswerAck.ok).toBe(false);

    const [a1Res, a2Res] = (await Promise.all([
      c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 0, choice: 0 }),
      c2.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 0, choice: 1 }),
    ])) as [SocketAck, SocketAck];
    expect(a1Res).toEqual({ ok: true });
    expect(a2Res).toEqual({ ok: true });

    const dupAnswerAck = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, {
      questionIndex: 0,
      choice: 0,
    })) as SocketAck;
    expect(dupAnswerAck.ok).toBe(false);

    rig.advanceTime(25);
    await vi.waitFor(() => {
      expect(e1.filter((e) => e.name === LIVE_SERVER_EVENTS.QUESTION)).toHaveLength(2);
    });

    await c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 1, choice: 1 });
    await c2.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 1, choice: 0 });

    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(true);
      expect(e2.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(true);
    });

    const f1 = duelFinishedEventSchema.parse(
      e1.find((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)!.payload,
    );
    const f2 = duelFinishedEventSchema.parse(
      e2.find((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)!.payload,
    );
    expect(f1.myAttemptId).toBe(rig.attemptIds.a1);
    expect(f2.myAttemptId).toBe(rig.attemptIds.a2);
    expect(f1.winnerSeat).toBe(1);
    expect(rig.recordedAnswers).toHaveLength(4);
    expect(rig.finalizedCalls).toHaveLength(1);
    const progressEvents = e1.filter((e) => e.name === LIVE_SERVER_EVENTS.PROGRESS);
    expect(progressEvents.length).toBeGreaterThanOrEqual(2);
    for (const ev of progressEvents) {
      expect(duelProgressEventSchema.safeParse(ev.payload).success).toBe(true);
    }
  });

  it('rejects non-seated users, unknown slugs, and link-mode duels with error and disconnect', async () => {
    const rig = await setupRig();
    const outsider = await connectUser(rig, rig.users.outsider);
    const outsiderEvents = captureAllEvents(outsider);
    const outsiderDisconnected = new Promise<void>((resolve) => {
      outsider.once('disconnect', () => {
        resolve();
      });
    });
    const ack = (await outsider.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: rig.duel.slug,
    })) as SocketAck;
    expect(ack.ok).toBe(false);
    if (!ack.ok) expect(ack.error.code).toBe('FORBIDDEN');
    await outsiderDisconnected;
    expect(outsiderEvents.some((e) => e.name === LIVE_SERVER_EVENTS.ERROR)).toBe(true);

    const c1 = await connectUser(rig, rig.users.u1);
    const c1Disconnected = new Promise<void>((resolve) => {
      c1.once('disconnect', () => {
        resolve();
      });
    });
    const unknownAck = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: 'MissingSlug',
    })) as SocketAck;
    expect(unknownAck.ok).toBe(false);
    if (!unknownAck.ok) expect(unknownAck.error.code).toBe('NOT_FOUND');
    await c1Disconnected;
  });

  it('handles reconnect within window, opponent-status, forfeit on timeout, and socket rate limiting', async () => {
    const rig = await setupRig({
      questionCount: 2,
      engineConfig: {
        countdownMs: 20,
        roundMs: 300,
        nextQuestionDelayMs: 20,
        reconnectWindowMs: 80,
      },
    });
    const c1 = await connectUser(rig, rig.users.u1);
    const c2 = await connectUser(rig, rig.users.u2);
    const e1 = captureAllEvents(c1);
    const e2 = captureAllEvents(c2);

    await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
    await c2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
    await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY);
    await c2.emitWithAck(LIVE_CLIENT_EVENTS.READY);

    rig.advanceTime(25);
    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.QUESTION)).toBe(true);
    });

    c2.disconnect();
    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.OPPONENT_STATUS)).toBe(true);
    });
    const oppDown = duelOpponentStatusEventSchema.parse(
      e1.find((e) => e.name === LIVE_SERVER_EVENTS.OPPONENT_STATUS)!.payload,
    );
    expect(oppDown.connected).toBe(false);
    expect(oppDown.reconnectBy).not.toBeNull();

    rig.advanceTime(40);
    const c2Rejoined = await connectUser(rig, rig.users.u2);
    const e2Rejoined = captureAllEvents(c2Rejoined);
    await c2Rejoined.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });

    await vi.waitFor(() => {
      expect(e2Rejoined.some((e) => e.name === LIVE_SERVER_EVENTS.STATE)).toBe(true);
      expect(
        e1.filter((e) => e.name === LIVE_SERVER_EVENTS.OPPONENT_STATUS).length,
      ).toBeGreaterThanOrEqual(2);
    });
    const snapshot = duelStateEventSchema.parse(
      e2Rejoined.find((e) => e.name === LIVE_SERVER_EVENTS.STATE)!.payload,
    );
    expect(snapshot.phase).toBe('question');
    expect(snapshot.mySeat).toBe(2);

    c2Rejoined.disconnect();
    await vi.waitFor(() => {
      expect(
        e1.filter((e) => e.name === LIVE_SERVER_EVENTS.OPPONENT_STATUS).length,
      ).toBeGreaterThanOrEqual(3);
    });
    rig.advanceTime(90);
    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(true);
    });
    const forfeited = duelFinishedEventSchema.parse(
      e1.find((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)!.payload,
    );
    expect(forfeited.reason).toBe('forfeit');
    expect(forfeited.forfeitSeat).toBe(2);
    expect(forfeited.winnerSeat).toBe(1);

    const rigRate = await setupRig({ questionCount: 2 });
    const spammer = await connectUser(rigRate, rigRate.users.u1);
    const spammerEvents = captureAllEvents(spammer);
    await spammer.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rigRate.duel.slug });
    for (let i = 0; i < 15; i += 1) {
      spammer.emit(LIVE_CLIENT_EVENTS.READY, {});
    }
    await vi.waitFor(() => {
      expect(
        spammerEvents.some(
          (e) =>
            e.name === LIVE_SERVER_EVENTS.ERROR &&
            (e.payload as { code: string }).code === 'RATE_LIMITED',
        ),
      ).toBe(true);
    });
    expect(e2).toBeDefined();
  });

  it('handles duel:leave in lobby and active play, multi-tab same seat, and lifecycle hooks', async () => {
    const lobbyRig = await setupRig({ seat2Joined: false });
    const c1 = await connectUser(lobbyRig, lobbyRig.users.u1);
    const e1 = captureAllEvents(c1);
    await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: lobbyRig.duel.slug });

    // onSeatJoined merges seat2 and broadcasts updated duel:lobby
    const updatedLobbyState = reduceLiveEvent((await lobbyRig.stateStore.get(lobbyRig.duel.id))!, {
      type: 'seat_joined',
      userId: lobbyRig.users.u2.id,
      name: lobbyRig.users.u2.name,
      nowMs: 1_000_005,
    }).state;
    await lobbyRig.stateStore.set({
      ...(await lobbyRig.stateStore.get(lobbyRig.duel.id))!,
      seat2: null,
    });
    await lobbyRig.gateway.onSeatJoined(updatedLobbyState);
    await vi.waitFor(() => {
      const lobbies = e1.filter((e) => e.name === LIVE_SERVER_EVENTS.LOBBY);
      expect(lobbies.length).toBeGreaterThanOrEqual(2);
    });

    // Leave during lobby -> abandoned
    const leaveLobbyAck = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.LEAVE, {})) as SocketAck;
    expect(leaveLobbyAck).toEqual({ ok: true });
    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(true);
    });
    const abandonedFinish = duelFinishedEventSchema.parse(
      e1.find((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)!.payload,
    );
    expect(abandonedFinish.reason).toBe('abandoned');

    // Leave during active question + multi-tab same seat (1st tab disconnect keeps seat connected)
    const activeRig = await setupRig({
      questionCount: 2,
      engineConfig: {
        countdownMs: 15,
        roundMs: 400,
        nextQuestionDelayMs: 20,
        reconnectWindowMs: 200,
      },
    });
    const tabA = await connectUser(activeRig, activeRig.users.u1);
    const tabB = await connectUser(activeRig, activeRig.users.u1);
    const p2 = await connectUser(activeRig, activeRig.users.u2);
    const p2Events = captureAllEvents(p2);

    await tabA.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: activeRig.duel.slug });
    await tabB.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: activeRig.duel.slug });
    await p2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: activeRig.duel.slug });

    await tabA.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await p2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    activeRig.advanceTime(25);
    await vi.waitFor(() => {
      expect(p2Events.some((e) => e.name === LIVE_SERVER_EVENTS.QUESTION)).toBe(true);
    });

    tabA.disconnect();
    await new Promise((r) => setTimeout(r, 25));
    expect(p2Events.some((e) => e.name === LIVE_SERVER_EVENTS.OPPONENT_STATUS)).toBe(false);

    const activeLeaveAck = (await tabB.emitWithAck(LIVE_CLIENT_EVENTS.LEAVE, {})) as SocketAck;
    expect(activeLeaveAck).toEqual({ ok: true });
    await vi.waitFor(() => {
      expect(p2Events.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(true);
    });
    const forfeitFinish = duelFinishedEventSchema.parse(
      p2Events.find((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)!.payload,
    );
    expect(forfeitFinish.reason).toBe('forfeit');
    expect(forfeitFinish.forfeitSeat).toBe(1);
    expect(forfeitFinish.winnerSeat).toBe(2);

    // onDuelExpired + recoverOnBoot + expiry timer path
    const expiryRig = await setupRig({
      duelOverrides: {
        expiresAt: new Date(1_000_030),
      },
    });
    const expClient = await connectUser(expiryRig, expiryRig.users.u1);
    const expEvents = captureAllEvents(expClient);
    await expClient.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: expiryRig.duel.slug });
    await expiryRig.gateway.onDuelExpired(expiryRig.duel.id, [expiryRig.users.u1.id]);
    await vi.waitFor(() => {
      expect(
        expEvents.some(
          (e) =>
            e.name === LIVE_SERVER_EVENTS.ERROR && (e.payload as { code: string }).code === 'GONE',
        ),
      ).toBe(true);
    });

    vi.mocked(expiryRig.liveService.recoverInProgressLiveDuelsOnBoot).mockResolvedValueOnce({
      abandonedCount: 1,
      expiredCount: 1,
      survivingWaiting: [expiryRig.duel],
    });
    await expiryRig.gateway.recoverOnBoot();
    expect(expiryRig.timers.has(expiryRig.duel.id, 'expiry')).toBe(true);
    expiryRig.advanceTime(40);
    expiryRig.gateway.onDuelCreated({
      ...(await expiryRig.stateStore.get(expiryRig.duel.id))!,
      expiresAtMs: 1_000_020,
    });
    await vi.waitFor(() => {
      expect(expiryRig.liveService.expireWaitingLiveDuel).toHaveBeenCalled();
    });
  });

  it('validates payloads, handles pre-join / expired / link-mode / terminal duels and unavailable store', async () => {
    const rig = await setupRig();
    const c1 = await connectUser(rig, rig.users.u1);
    const e1 = captureAllEvents(c1);

    // Pre-join actions return 403 FORBIDDEN
    const preReady = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {})) as SocketAck;
    expect(preReady.ok).toBe(false);
    if (!preReady.ok) expect(preReady.error.code).toBe('FORBIDDEN');

    // Invalid payloads return VALIDATION_ERROR
    const badJoin = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: 'ab' })) as SocketAck;
    expect(badJoin.ok).toBe(false);
    if (!badJoin.ok) expect(badJoin.error.code).toBe('VALIDATION_ERROR');

    const badReady = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY, { extra: 1 })) as SocketAck;
    expect(badReady.ok).toBe(false);
    if (!badReady.ok) expect(badReady.error.code).toBe('VALIDATION_ERROR');

    const badLeave = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.LEAVE, { extra: 1 })) as SocketAck;
    expect(badLeave.ok).toBe(false);
    if (!badLeave.ok) expect(badLeave.error.code).toBe('VALIDATION_ERROR');

    // Terminal finished duel emits duel:finished immediately on join
    rig.duel.status = 'finished';
    const finishedJoinAck = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: rig.duel.slug,
    })) as SocketAck;
    expect(finishedJoinAck).toEqual({ ok: true });
    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(true);
    });

    // Expired status duel returns GONE and disconnects
    const rigExpired = await setupRig({ duelOverrides: { status: 'expired' } });
    const cExp = await connectUser(rigExpired, rigExpired.users.u1);
    const expAck = (await cExp.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: rigExpired.duel.slug,
    })) as SocketAck;
    expect(expAck.ok).toBe(false);
    if (!expAck.ok) expect(expAck.error.code).toBe('GONE');

    // Link-mode duel returns FORBIDDEN and disconnects
    const rigLink = await setupRig({ duelOverrides: { mode: 'link' } });
    const cLink = await connectUser(rigLink, rigLink.users.u1);
    const linkAck = (await cLink.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: rigLink.duel.slug,
    })) as SocketAck;
    expect(linkAck.ok).toBe(false);
    if (!linkAck.ok) expect(linkAck.error.code).toBe('FORBIDDEN');

    // Store unavailable returns LIVE_UNAVAILABLE
    vi.spyOn(rig.stateStore, 'isAvailable').mockReturnValue(false);
    const cUnavail = await connectUser(rig, rig.users.u1);
    const unavailAck = (await cUnavail.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: rig.duel.slug,
    })) as SocketAck;
    expect(unavailAck.ok).toBe(false);
    if (!unavailAck.ok) expect(unavailAck.error.code).toBe('LIVE_UNAVAILABLE');
  });
});
