import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as createClient } from 'socket.io-client';
import type { Socket as ClientSocket } from 'socket.io-client';
import { expect, vi } from 'vitest';
import type { AuthUser } from '../../src/core/auth/active-user.js';
import { signAccessToken } from '../../src/core/auth/tokens.js';
import { ACCESS_COOKIE_NAME } from '../../src/core/config/constants.js';
import { SOCKET_IO_PATH } from '../../src/core/config/duels.js';
import type { Duel } from '../../src/core/db/schema/activity.js';
import { createSocketServer } from '../../src/core/realtime/socket-server.js';
import {
  createInitialLiveState,
  reduceLiveEvent,
} from '../../src/modules/duels/live/live.engine.js';
import type {
  LiveEngineConfig,
  LiveQuestionSnapshot,
} from '../../src/modules/duels/live/live.engine.js';
import { LIVE_SERVER_EVENTS } from '../../src/modules/duels/live/live.events.js';
import { attachLiveDuelGateway } from '../../src/modules/duels/live/live.gateway.js';
import type { LiveDuelService } from '../../src/modules/duels/live/live.service.js';
import { createMemoryLiveStateStore } from '../../src/modules/duels/live/live.state.js';
import { createLiveTimers } from '../../src/modules/duels/live/live.timers.js';
import { captureLogger } from './capture-logger.js';
import type { LogLine } from './capture-logger.js';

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

export type Rig = {
  baseUrl: string;
  duel: Duel;
  users: { u1: AuthUser; u2: AuthUser; outsider: AuthUser };
  attemptIds: { a1: string; a2: string };
  stateStore: ReturnType<typeof createMemoryLiveStateStore>;
  timers: ReturnType<typeof createLiveTimers>;
  gateway: ReturnType<typeof attachLiveDuelGateway>;
  liveService: LiveDuelService;
  recordedAnswers: {
    attemptId: string;
    position: number;
    choice: number;
    isCorrect: boolean;
    answeredAt: Date;
  }[];
  finalizedCalls: unknown[];
  clients: ClientSocket[];
  logLines: LogLine[];
  blockUser: (userId: string) => void;
  failNextActiveUserLookup: () => void;
  advanceTime: (ms: number) => void;
  closeAll: () => Promise<void>;
};

const rigs: Rig[] = [];

export async function closeAllRigs(): Promise<void> {
  for (const rig of rigs.splice(0)) {
    await rig.closeAll();
  }
}

export async function setupRig(
  options: {
    questionCount?: number;
    engineConfig?: LiveEngineConfig;
    duelOverrides?: Partial<Duel>;
    seat2Joined?: boolean;
    storeSeat2?: boolean;
    timerRetry?: { delayMs: number; maxDelayMs: number; maxAttempts: number };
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

  const lobbyState = createInitialLiveState({
    duelId: duel.id,
    slug: duel.slug,
    creatorId: u1.id,
    creatorName: u1.name,
    questions,
    createdAtMs: duel.createdAt.getTime(),
    expiresAtMs: duel.expiresAt.getTime(),
  });
  const joinedState = reduceLiveEvent(lobbyState, {
    type: 'seat_joined',
    userId: u2.id,
    name: u2.name,
    nowMs,
  }).state;
  const initialState = (options.seat2Joined ?? true) ? joinedState : lobbyState;

  const stateStore = createMemoryLiveStateStore({ now: () => new Date(nowMs) });
  await stateStore.set((options.storeSeat2 ?? true) ? initialState : lobbyState);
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
      const stored = recordedAnswers.find(
        (a) => a.attemptId === input.attemptId && a.position === input.position,
      );
      if (stored) return Promise.resolve({ choice: stored.choice, answeredAt: stored.answeredAt });
      recordedAnswers.push(input);
      return Promise.resolve({ choice: input.choice, answeredAt: input.answeredAt });
    }),
    loadStoredLiveAnswers: vi
      .fn()
      .mockImplementation((input: { attemptIds: readonly string[]; position: number }) =>
        Promise.resolve(
          recordedAnswers
            .filter((a) => input.attemptIds.includes(a.attemptId) && a.position === input.position)
            .map((a) => ({ attemptId: a.attemptId, choice: a.choice, answeredAt: a.answeredAt })),
        ),
      ),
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
  const { logger, lines: logLines } = captureLogger();
  let failNextLookup = false;
  const loadActiveUser = (id: string): Promise<AuthUser | undefined> => {
    if (failNextLookup) {
      failNextLookup = false;
      return Promise.reject(new Error('db down'));
    }
    return Promise.resolve(usersMap.get(id));
  };

  const socketServer = createSocketServer({
    httpServer,
    env: { APP_URL, JWT_ACCESS_SECRET: SECRET, TRUST_PROXY: 0 },
    redis: null,
    logger,
    loadActiveUser,
    now: () => new Date(nowMs),
  });

  const timers = createLiveTimers({ now: () => new Date(nowMs) });
  const gateway = attachLiveDuelGateway({
    io: socketServer.io,
    liveService,
    liveStateStore: stateStore,
    timers,
    logger,
    loadActiveUser,
    engineConfig: options.engineConfig ?? {
      countdownMs: 30,
      roundMs: 120,
      nextQuestionDelayMs: 20,
      reconnectWindowMs: 80,
    },
    now: () => new Date(nowMs),
    timerRetryDelayMs: options.timerRetry?.delayMs ?? 10,
    timerRetryMaxAttempts: options.timerRetry?.maxAttempts ?? 3,
    timerRetryMaxDelayMs: options.timerRetry?.maxDelayMs ?? 40,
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
    logLines,
    blockUser: (userId) => {
      usersMap.delete(userId);
    },
    failNextActiveUserLookup: () => {
      failNextLookup = true;
    },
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

export async function connectUser(rig: Rig, user: AuthUser): Promise<ClientSocket> {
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

export function captureAllEvents(client: ClientSocket): { name: string; payload: unknown }[] {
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
