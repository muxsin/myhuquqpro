import type { AuthUser } from '../../../core/auth/active-user.js';
import {
  DUEL_LIVE_TIMER_RETRY_DELAY_MS,
  DUEL_LIVE_TIMER_RETRY_MAX_ATTEMPTS,
  DUEL_LIVE_TIMER_RETRY_MAX_DELAY_MS,
} from '../../../core/config/duels.js';
import type { Logger } from '../../../core/logger/logger.js';
import { attachSocketRateLimit } from '../../../core/realtime/socket-rate-limit.js';
import type { RealtimeServer, RealtimeSocket } from '../../../core/realtime/socket-server.js';
import {
  DEFAULT_LIVE_ENGINE_CONFIG,
  buildCountdownEvent,
  buildFinishedEvent,
  buildLobbyEvent,
  buildOpponentStatusEvent,
  buildProgressEvent,
  buildQuestionEvent,
  buildStateEvent,
  computeSeatDurationMs,
  reduceLiveEvent,
} from './live.engine.js';
import type {
  LiveDuelState,
  LiveEffect,
  LiveEngineConfig,
  LiveEngineEvent,
  LiveReduceResult,
  LiveSeatState,
} from './live.engine.js';
import {
  LIVE_CLIENT_EVENTS,
  LIVE_SERVER_EVENTS,
  duelAnswerPayloadSchema,
  duelJoinPayloadSchema,
  duelLeavePayloadSchema,
  duelReadyPayloadSchema,
} from './live.events.js';
import type { DuelErrorEvent, LiveSeatNumber, SocketAck } from './live.events.js';
import type { LiveDuelService } from './live.service.js';
import type { LiveStateStore } from './live.state.js';
import type { LiveTimerKey, LiveTimers } from './live.timers.js';

export type LiveDuelGatewayDeps = {
  io: RealtimeServer;
  liveService: LiveDuelService;
  liveStateStore: LiveStateStore;
  timers: LiveTimers;
  logger: Logger;
  loadActiveUser: (userId: string) => Promise<AuthUser | undefined>;
  engineConfig?: LiveEngineConfig | undefined;
  now?: (() => Date) | undefined;
  timerRetryDelayMs?: number | undefined;
  timerRetryMaxAttempts?: number | undefined;
  timerRetryMaxDelayMs?: number | undefined;
};

export type LiveDuelGateway = {
  onDuelCreated: (state: LiveDuelState) => void;
  onSeatJoined: (state: LiveDuelState) => Promise<void>;
  onDuelExpired: (duelId: string, userIds: readonly string[]) => Promise<void>;
  recoverOnBoot: () => Promise<void>;
  close: () => void;
};

type SocketBinding = {
  duelId: string;
  seat: LiveSeatNumber;
};

class StoredAnswerMismatchError extends Error {
  constructor(
    readonly choice: number,
    readonly answeredAtMs: number,
  ) {
    super('Stored live answer differs from the submitted one');
  }
}

function roomName(duelId: string): string {
  return `duel:${duelId}`;
}

function extractPayloadAndAck(args: readonly unknown[]): {
  payload: unknown;
  ack: ((response: SocketAck) => void) | undefined;
  tooManyArgs: boolean;
} {
  if (args.length === 0) {
    return { payload: undefined, ack: undefined, tooManyArgs: false };
  }
  const last = args[args.length - 1];
  if (typeof last === 'function') {
    return {
      payload: args.length >= 2 ? args[0] : undefined,
      ack: last as (response: SocketAck) => void,
      tooManyArgs: args.length > 2,
    };
  }
  return {
    payload: args[0],
    ack: undefined,
    tooManyArgs: args.length > 1,
  };
}

function sendError(
  socket: RealtimeSocket,
  ack: ((response: SocketAck) => void) | undefined,
  code: string,
  message: string,
): void {
  const error: DuelErrorEvent = { code, message };
  socket.emit(LIVE_SERVER_EVENTS.ERROR, error);
  ack?.({ ok: false, error });
}

function isSocketDisconnected(socket: RealtimeSocket): boolean {
  return socket.disconnected;
}

export function attachLiveDuelGateway({
  io,
  liveService,
  liveStateStore,
  timers,
  logger,
  loadActiveUser,
  engineConfig = DEFAULT_LIVE_ENGINE_CONFIG,
  now = () => new Date(),
  timerRetryDelayMs = DUEL_LIVE_TIMER_RETRY_DELAY_MS,
  timerRetryMaxAttempts = DUEL_LIVE_TIMER_RETRY_MAX_ATTEMPTS,
  timerRetryMaxDelayMs = DUEL_LIVE_TIMER_RETRY_MAX_DELAY_MS,
}: LiveDuelGatewayDeps): LiveDuelGateway {
  const duelLocks = new Map<string, Promise<void>>();
  const socketsByDuel = new Map<string, { 1: Set<RealtimeSocket>; 2: Set<RealtimeSocket> }>();
  const socketBindings = new Map<RealtimeSocket, SocketBinding>();

  async function withDuelLock<T>(duelId: string, work: () => Promise<T>): Promise<T> {
    const previous = duelLocks.get(duelId) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = previous.then(() => current);
    duelLocks.set(duelId, chained);

    await previous;
    try {
      return await work();
    } finally {
      release();
      if (duelLocks.get(duelId) === chained) {
        duelLocks.delete(duelId);
      }
    }
  }

  function getOrCreateDuelSeats(duelId: string): {
    1: Set<RealtimeSocket>;
    2: Set<RealtimeSocket>;
  } {
    let seats = socketsByDuel.get(duelId);
    if (!seats) {
      seats = { 1: new Set(), 2: new Set() };
      socketsByDuel.set(duelId, seats);
    }
    return seats;
  }

  function getSeatSockets(duelId: string, seat: LiveSeatNumber): ReadonlySet<RealtimeSocket> {
    const seats = socketsByDuel.get(duelId);
    if (!seats) return new Set();
    return seat === 1 ? seats[1] : seats[2];
  }

  function emitToSeat(duelId: string, seat: LiveSeatNumber, event: string, payload: unknown): void {
    for (const sock of getSeatSockets(duelId, seat)) {
      sock.emit(event, payload);
    }
  }

  function clearDuelRoomTracking(duelId: string): void {
    const seats = socketsByDuel.get(duelId);
    if (!seats) return;
    for (const sock of [...seats[1], ...seats[2]]) {
      socketBindings.delete(sock);
      void sock.leave(roomName(duelId));
    }
    socketsByDuel.delete(duelId);
  }

  function notifyExpiredAndClear(duelId: string): void {
    const expiredError: DuelErrorEvent = { code: 'GONE', message: 'Duel has expired' };
    emitToSeat(duelId, 1, LIVE_SERVER_EVENTS.ERROR, expiredError);
    emitToSeat(duelId, 2, LIVE_SERVER_EVENTS.ERROR, expiredError);
    clearDuelRoomTracking(duelId);
  }

  function scheduleTimer(duelId: string, key: LiveTimerKey, fireAtMs: number, attempt = 0): void {
    timers.schedule(duelId, key, fireAtMs, () => handleTimerFire(duelId, key, attempt));
  }

  async function replayStoredAnswers(
    state: LiveDuelState,
    closed: LiveDuelState,
    nowMs: number,
  ): Promise<{ state: LiveDuelState; effects: LiveEffect[] }> {
    const index = state.currentIndex;
    const missing = [state.seat1, state.seat2].filter(
      (seat): seat is LiveSeatState & { attemptId: string } =>
        seat !== null &&
        seat.attemptId !== null &&
        (seat.seat === 1 ? closed.seat1 : closed.seat2)?.answers[index] === null,
    );
    if (missing.length === 0) return { state, effects: [] };

    const stored = await liveService.loadStoredLiveAnswers({
      attemptIds: missing.map((seat) => seat.attemptId),
      position: index,
    });
    let current = state;
    const effects: LiveEffect[] = [];
    for (const seat of missing) {
      const row = stored.find((r) => r.attemptId === seat.attemptId);
      if (!row) continue;
      const replayed = reduceLiveEvent(
        current,
        {
          type: 'answer',
          seat: seat.seat,
          questionIndex: index,
          choice: row.choice,
          nowMs,
          answeredAtMs: row.answeredAt.getTime(),
        },
        engineConfig,
      );
      if (replayed.error) continue;
      logger.warn(
        { duelId: state.duelId, seat: seat.seat, questionIndex: index },
        'live duel answer restored from Postgres before round close',
      );
      current = replayed.state;
      effects.push(...replayed.effects.filter((e) => e.type !== 'persist_answer'));
    }
    return { state: current, effects };
  }

  async function reduceWithStoredAnswers(
    state: LiveDuelState,
    event: LiveEngineEvent,
    nowMs: number,
  ): Promise<LiveReduceResult> {
    const direct = reduceLiveEvent(state, event, engineConfig);
    if (direct.error || state.phase !== 'question' || direct.state.phase === 'question') {
      return direct;
    }
    const replayed = await replayStoredAnswers(state, direct.state, nowMs);
    if (replayed.state === state) return direct;
    const next = reduceLiveEvent(replayed.state, event, engineConfig);
    if (next.error) return { state: replayed.state, effects: replayed.effects };
    return { state: next.state, effects: [...replayed.effects, ...next.effects] };
  }

  async function applyEffects(
    state: LiveDuelState,
    effects: readonly LiveEffect[],
    options: { joiningSocket?: RealtimeSocket | undefined; persistUpdatedState: boolean },
  ): Promise<void> {
    const nowMs = now().getTime();
    const hasTerminalPersistence = effects.some(
      (e) => e.type === 'finish_duel' || e.type === 'expire_duel',
    );

    let workingState = state;

    for (const effect of effects) {
      switch (effect.type) {
        case 'start_duel': {
          const created = await liveService.createAttemptsForLiveDuel({
            duelId: workingState.duelId,
            now: new Date(effect.startedAtMs),
          });
          workingState = {
            ...workingState,
            seat1: { ...workingState.seat1, attemptId: created.seat1AttemptId },
            seat2: workingState.seat2
              ? { ...workingState.seat2, attemptId: created.seat2AttemptId }
              : null,
          };
          break;
        }

        case 'persist_answer': {
          const seatState = effect.seat === 1 ? workingState.seat1 : workingState.seat2;
          if (seatState?.attemptId) {
            const stored = await liveService.recordLiveAnswer({
              attemptId: seatState.attemptId,
              position: effect.questionIndex,
              choice: effect.choice,
              isCorrect: effect.isCorrect,
              answeredAt: new Date(effect.answeredAtMs),
            });
            if (
              stored &&
              (stored.choice !== effect.choice ||
                stored.answeredAt.getTime() !== effect.answeredAtMs)
            ) {
              throw new StoredAnswerMismatchError(stored.choice, stored.answeredAt.getTime());
            }
          }
          break;
        }

        case 'finish_duel': {
          const seats = [
            workingState.seat1,
            ...(workingState.seat2 ? [workingState.seat2] : []),
          ].map((seat) => ({
            seat: seat.seat,
            userId: seat.userId,
            attemptId: seat.attemptId,
            correctCount: seat.correctCount,
            durationMs: seat.durationMs ?? computeSeatDurationMs(seat, engineConfig.roundMs),
            result: seat.result,
          }));
          await liveService.finalizeLiveDuel({
            duelId: workingState.duelId,
            status: effect.status,
            winnerSeat: effect.winnerSeat,
            finishedAt: new Date(effect.finishedAtMs),
            seats,
          });
          break;
        }

        case 'expire_duel':
          await liveService.expireWaitingLiveDuel({
            duelId: workingState.duelId,
            now: new Date(effect.finishedAtMs),
          });
          break;

        default:
          break;
      }
    }

    if (options.persistUpdatedState && !hasTerminalPersistence) {
      await liveStateStore.set(workingState);
    }

    for (const effect of effects) {
      switch (effect.type) {
        case 'start_duel':
        case 'persist_answer':
        case 'finish_duel':
          break;

        case 'emit_lobby': {
          emitToSeat(
            workingState.duelId,
            1,
            LIVE_SERVER_EVENTS.LOBBY,
            buildLobbyEvent(workingState, 1, nowMs),
          );
          if (workingState.seat2) {
            emitToSeat(
              workingState.duelId,
              2,
              LIVE_SERVER_EVENTS.LOBBY,
              buildLobbyEvent(workingState, 2, nowMs),
            );
          }
          break;
        }

        case 'emit_countdown': {
          const payload = buildCountdownEvent(workingState, nowMs);
          emitToSeat(workingState.duelId, 1, LIVE_SERVER_EVENTS.COUNTDOWN, payload);
          emitToSeat(workingState.duelId, 2, LIVE_SERVER_EVENTS.COUNTDOWN, payload);
          break;
        }

        case 'emit_question': {
          const payload = buildQuestionEvent(workingState, effect.questionIndex, nowMs);
          emitToSeat(workingState.duelId, 1, LIVE_SERVER_EVENTS.QUESTION, payload);
          emitToSeat(workingState.duelId, 2, LIVE_SERVER_EVENTS.QUESTION, payload);
          break;
        }

        case 'emit_progress': {
          const payload = buildProgressEvent(
            workingState,
            effect.questionIndex,
            effect.roundClosed,
          );
          emitToSeat(workingState.duelId, 1, LIVE_SERVER_EVENTS.PROGRESS, payload);
          emitToSeat(workingState.duelId, 2, LIVE_SERVER_EVENTS.PROGRESS, payload);
          break;
        }

        case 'emit_opponent_status': {
          const payload = buildOpponentStatusEvent(workingState, effect.subjectSeat, nowMs);
          emitToSeat(
            workingState.duelId,
            effect.targetSeat,
            LIVE_SERVER_EVENTS.OPPONENT_STATUS,
            payload,
          );
          break;
        }

        case 'send_state': {
          const payload = buildStateEvent(workingState, effect.seat, nowMs, engineConfig.roundMs);
          if (options.joiningSocket) {
            options.joiningSocket.emit(LIVE_SERVER_EVENTS.STATE, payload);
          } else {
            emitToSeat(workingState.duelId, effect.seat, LIVE_SERVER_EVENTS.STATE, payload);
          }
          break;
        }

        case 'emit_finished': {
          emitToSeat(
            workingState.duelId,
            1,
            LIVE_SERVER_EVENTS.FINISHED,
            buildFinishedEvent(workingState, 1, engineConfig.roundMs),
          );
          if (workingState.seat2) {
            emitToSeat(
              workingState.duelId,
              2,
              LIVE_SERVER_EVENTS.FINISHED,
              buildFinishedEvent(workingState, 2, engineConfig.roundMs),
            );
          }
          clearDuelRoomTracking(workingState.duelId);
          break;
        }

        case 'expire_duel':
          notifyExpiredAndClear(workingState.duelId);
          break;

        case 'schedule_timer':
          scheduleTimer(workingState.duelId, effect.key, effect.fireAtMs);
          break;

        case 'cancel_timer':
          timers.cancel(workingState.duelId, effect.key);
          break;

        case 'cancel_all_timers':
          timers.cancelAllForDuel(workingState.duelId);
          break;
      }
    }
  }

  async function handleTimerFire(
    duelId: string,
    key: LiveTimerKey,
    attempt: number,
  ): Promise<void> {
    let failure: unknown = null;
    try {
      if (await withDuelLock(duelId, () => runTimer(duelId, key))) return;
    } catch (error) {
      failure = error;
    }

    if (timers.has(duelId, key)) return;
    const context = { err: failure, duelId, timerKey: key, attempt: attempt + 1 };
    if (attempt >= timerRetryMaxAttempts) {
      logger.error(context, 'live duel timer failed after retries');
      return;
    }
    logger.warn(context, 'live duel timer failed, retrying');
    const delayMs = Math.min(timerRetryDelayMs * 2 ** attempt, timerRetryMaxDelayMs);
    scheduleTimer(duelId, key, now().getTime() + delayMs, attempt + 1);
  }

  async function runTimer(duelId: string, key: LiveTimerKey): Promise<boolean> {
    if (!liveStateStore.isAvailable()) return false;
    const state = await liveStateStore.get(duelId);
    if (!state) return true;

    const nowMs = now().getTime();
    let event;
    switch (key) {
      case 'expiry':
        event = { type: 'waiting_expired' as const, nowMs };
        break;
      case 'countdown':
        event = { type: 'countdown_ended' as const, nowMs };
        break;
      case 'round_end':
        event = { type: 'round_timeout' as const, questionIndex: state.currentIndex, nowMs };
        break;
      case 'next_round':
        event = { type: 'next_round' as const, nowMs };
        break;
      case 'reconnect:1':
        event = { type: 'reconnect_timeout' as const, seat: 1 as const, nowMs };
        break;
      case 'reconnect:2':
        event = { type: 'reconnect_timeout' as const, seat: 2 as const, nowMs };
        break;
    }

    const reduced = await reduceWithStoredAnswers(state, event, nowMs);
    if (reduced.error || reduced.effects.length === 0) {
      if (key === 'expiry' && state.phase === 'lobby') {
        const remaining = state.expiresAtMs - nowMs;
        if (remaining > 0 && remaining <= 50) {
          scheduleTimer(duelId, key, state.expiresAtMs + 1);
        }
      } else if (key === 'reconnect:1' || key === 'reconnect:2') {
        const seatState = key === 'reconnect:1' ? state.seat1 : state.seat2;
        if (seatState && !seatState.connected && seatState.reconnectDeadlineMs !== null) {
          const remaining = seatState.reconnectDeadlineMs - nowMs;
          if (remaining > 0 && remaining <= 50) {
            scheduleTimer(duelId, key, seatState.reconnectDeadlineMs + 1);
          }
        }
      }
      return true;
    }

    await applyEffects(reduced.state, reduced.effects, {
      persistUpdatedState: reduced.state !== state,
    });
    return true;
  }

  async function detachSocketFromDuel(socket: RealtimeSocket): Promise<void> {
    const binding = socketBindings.get(socket);
    if (!binding) return;

    socketBindings.delete(socket);
    const duelSeats = socketsByDuel.get(binding.duelId);
    const seatSet = duelSeats ? (binding.seat === 1 ? duelSeats[1] : duelSeats[2]) : undefined;
    seatSet?.delete(socket);
    if (duelSeats?.[1].size === 0 && duelSeats[2].size === 0) {
      socketsByDuel.delete(binding.duelId);
    }
    void socket.leave(roomName(binding.duelId));

    if (seatSet && seatSet.size > 0) {
      return;
    }

    await withDuelLock(binding.duelId, async () => {
      if (getSeatSockets(binding.duelId, binding.seat).size > 0) return;
      if (!liveStateStore.isAvailable()) return;
      const state = await liveStateStore.get(binding.duelId);
      if (!state) return;

      const reduced = reduceLiveEvent(
        state,
        { type: 'disconnect', seat: binding.seat, nowMs: now().getTime() },
        engineConfig,
      );
      if (reduced.error || reduced.effects.length === 0) return;
      await applyEffects(reduced.state, reduced.effects, {
        persistUpdatedState: reduced.state !== state,
      });
    });
  }

  async function ensureActiveUser(
    socket: RealtimeSocket,
    ack: ((response: SocketAck) => void) | undefined,
  ): Promise<boolean> {
    let active: AuthUser | undefined;
    try {
      active = await loadActiveUser(socket.data.user.id);
    } catch (error) {
      logger.warn(
        { err: error, userId: socket.data.user.id },
        'live duel active user check failed',
      );
      sendError(socket, ack, 'INTERNAL', 'Action was not saved, try again');
      return false;
    }
    if (active) return true;
    sendError(socket, ack, 'UNAUTHORIZED', 'Authentication required');
    socket.disconnect(true);
    return false;
  }

  async function handleJoin(socket: RealtimeSocket, args: readonly unknown[]): Promise<void> {
    const { payload, ack, tooManyArgs } = extractPayloadAndAck(args);
    const parsed = duelJoinPayloadSchema.safeParse(payload);
    if (tooManyArgs || !parsed.success) {
      sendError(socket, ack, 'VALIDATION_ERROR', 'Invalid duel:join payload');
      return;
    }

    if (!(await ensureActiveUser(socket, ack))) return;

    if (!liveStateStore.isAvailable()) {
      sendError(socket, ack, 'LIVE_UNAVAILABLE', 'Live duels are currently unavailable');
      return;
    }

    const user = socket.data.user;
    const context = await liveService.loadDuelJoinContext(parsed.data.slug);
    if (!context) {
      sendError(socket, ack, 'NOT_FOUND', 'Duel not found');
      socket.disconnect(true);
      return;
    }

    const { duel, participants } = context;
    if (duel.mode !== 'live') {
      sendError(socket, ack, 'FORBIDDEN', 'Only live duels support WebSocket sessions');
      socket.disconnect(true);
      return;
    }

    const participantRow = participants.find((p) => p.participant.userId === user.id);
    if (!participantRow) {
      sendError(socket, ack, 'FORBIDDEN', 'You are not seated in this duel');
      socket.disconnect(true);
      return;
    }

    const currentNow = now();
    if (duel.status === 'expired') {
      sendError(socket, ack, 'GONE', 'Duel has expired');
      socket.disconnect(true);
      return;
    }
    if (duel.status === 'waiting' && duel.expiresAt.getTime() <= currentNow.getTime()) {
      const expired = await withDuelLock(duel.id, async () => {
        const liveState = await liveStateStore.get(duel.id);
        if (liveState && liveState.phase !== 'lobby') return false;
        const result = await liveService.expireWaitingLiveDuel({
          duelId: duel.id,
          now: currentNow,
        });
        if (!result.expired) return false;
        timers.cancelAllForDuel(duel.id);
        notifyExpiredAndClear(duel.id);
        return true;
      });
      if (expired) {
        sendError(socket, ack, 'GONE', 'Duel has expired');
        socket.disconnect(true);
        return;
      }
    }

    if (duel.status === 'finished' || duel.status === 'abandoned') {
      const finishedEvent = await liveService.buildTerminalFinishedEvent(duel.id, user.id);
      if (finishedEvent) {
        socket.emit(LIVE_SERVER_EVENTS.FINISHED, finishedEvent);
      }
      ack?.({ ok: true });
      return;
    }

    const existingBinding = socketBindings.get(socket);
    if (existingBinding && existingBinding.duelId !== duel.id) {
      await detachSocketFromDuel(socket);
    }

    const seat: LiveSeatNumber = participantRow.participant.seat === 1 ? 1 : 2;
    const joinedOk = await withDuelLock(duel.id, async () => {
      if (isSocketDisconnected(socket)) return false;

      const storedState =
        (await liveStateStore.get(duel.id)) ??
        (await liveService.loadOrRebuildWaitingLiveState(duel.id));
      if (isSocketDisconnected(socket)) return false;
      if (!storedState) {
        sendError(socket, ack, 'LIVE_UNAVAILABLE', 'Live duel state is unavailable');
        return false;
      }
      const seat2Row = participants.find((p) => p.participant.seat === 2);
      const healed =
        storedState.seat2 === null && seat2Row
          ? reduceLiveEvent(storedState, {
              type: 'seat_joined',
              userId: seat2Row.participant.userId,
              name: seat2Row.userName,
              nowMs: now().getTime(),
            })
          : null;
      const state = healed && !healed.error ? healed.state : storedState;

      const seats = getOrCreateDuelSeats(duel.id);
      const seatSet = seat === 1 ? seats[1] : seats[2];
      seatSet.add(socket);
      socketBindings.set(socket, { duelId: duel.id, seat });
      await socket.join(roomName(duel.id));
      if (isSocketDisconnected(socket)) {
        seatSet.delete(socket);
        socketBindings.delete(socket);
        void socket.leave(roomName(duel.id));
        return false;
      }

      const reduced = reduceLiveEvent(
        state,
        { type: 'connect', seat, nowMs: now().getTime() },
        engineConfig,
      );
      if (reduced.error) {
        seatSet.delete(socket);
        socketBindings.delete(socket);
        void socket.leave(roomName(duel.id));
        sendError(socket, ack, reduced.error.code, reduced.error.message);
        return false;
      }

      await applyEffects(reduced.state, reduced.effects, {
        joiningSocket: socket,
        persistUpdatedState: reduced.state !== storedState,
      });
      return true;
    });

    if (joinedOk && isSocketDisconnected(socket)) {
      await detachSocketFromDuel(socket);
      return;
    }

    if (joinedOk) {
      ack?.({ ok: true });
    }
  }

  async function handleSeatedAction(
    socket: RealtimeSocket,
    args: readonly unknown[],
    action: 'ready' | 'answer' | 'leave',
  ): Promise<void> {
    const { payload, ack, tooManyArgs } = extractPayloadAndAck(args);

    let event: LiveEngineEvent;
    if (action === 'ready') {
      const parsed = duelReadyPayloadSchema.safeParse(payload);
      if (tooManyArgs || !parsed.success) {
        sendError(socket, ack, 'VALIDATION_ERROR', 'Invalid duel:ready payload');
        return;
      }
      event = { type: 'ready', seat: 1, nowMs: 0 };
    } else if (action === 'leave') {
      const parsed = duelLeavePayloadSchema.safeParse(payload);
      if (tooManyArgs || !parsed.success) {
        sendError(socket, ack, 'VALIDATION_ERROR', 'Invalid duel:leave payload');
        return;
      }
      event = { type: 'leave', seat: 1, nowMs: 0 };
    } else {
      const parsed = duelAnswerPayloadSchema.safeParse(payload);
      if (tooManyArgs || !parsed.success) {
        sendError(socket, ack, 'VALIDATION_ERROR', 'Invalid duel:answer payload');
        return;
      }
      event = {
        type: 'answer',
        seat: 1,
        questionIndex: parsed.data.questionIndex,
        choice: parsed.data.choice,
        nowMs: 0,
      };
    }

    if (action === 'ready' && !(await ensureActiveUser(socket, ack))) return;

    const binding = socketBindings.get(socket);
    if (!binding) {
      sendError(socket, ack, 'FORBIDDEN', 'Join a live duel before sending actions');
      return;
    }

    await withDuelLock(binding.duelId, async () => {
      const activeBinding = socketBindings.get(socket);
      if (activeBinding?.duelId !== binding.duelId) {
        sendError(socket, ack, 'FORBIDDEN', 'No longer seated in this duel');
        return;
      }

      if (!liveStateStore.isAvailable()) {
        sendError(socket, ack, 'LIVE_UNAVAILABLE', 'Live duels are currently unavailable');
        return;
      }

      const state = await liveStateStore.get(binding.duelId);
      if (!state) {
        sendError(socket, ack, 'NOT_FOUND', 'Live duel not found');
        return;
      }

      const nowMs = now().getTime();
      const seatedEvent: LiveEngineEvent = {
        ...event,
        seat: activeBinding.seat,
        nowMs,
      };

      let reduced: LiveReduceResult;
      try {
        reduced = await reduceWithStoredAnswers(state, seatedEvent, nowMs);
      } catch (error) {
        logger.error({ err: error, duelId: binding.duelId, action }, 'live duel action failed');
        sendError(socket, ack, 'INTERNAL', 'Action was not saved, try again');
        return;
      }
      for (let pass = 0; ; pass += 1) {
        if (reduced.error) {
          sendError(socket, ack, reduced.error.code, reduced.error.message);
          return;
        }
        try {
          await applyEffects(reduced.state, reduced.effects, {
            persistUpdatedState: reduced.state !== state,
          });
          break;
        } catch (error) {
          if (
            error instanceof StoredAnswerMismatchError &&
            seatedEvent.type === 'answer' &&
            pass === 0
          ) {
            logger.warn(
              {
                duelId: binding.duelId,
                seat: seatedEvent.seat,
                questionIndex: seatedEvent.questionIndex,
              },
              'live duel answer replayed from Postgres',
            );
            reduced = reduceLiveEvent(
              state,
              { ...seatedEvent, choice: error.choice, answeredAtMs: error.answeredAtMs },
              engineConfig,
            );
            continue;
          }
          logger.error({ err: error, duelId: binding.duelId, action }, 'live duel action failed');
          sendError(socket, ack, 'INTERNAL', 'Action was not saved, try again');
          return;
        }
      }
      ack?.({ ok: true });
    });
  }

  io.on('connection', (socket) => {
    attachSocketRateLimit(socket, {
      now,
      onRateLimited: () => {
        socket.emit(LIVE_SERVER_EVENTS.ERROR, {
          code: 'RATE_LIMITED',
          message: 'Too many socket events',
        });
      },
    });

    socket.on(LIVE_CLIENT_EVENTS.JOIN, (...args: unknown[]) => {
      void handleJoin(socket, args).catch((error: unknown) => {
        logger.error({ err: error }, 'live duel join handler failed');
      });
    });

    socket.on(LIVE_CLIENT_EVENTS.READY, (...args: unknown[]) => {
      void handleSeatedAction(socket, args, 'ready').catch((error: unknown) => {
        logger.error({ err: error }, 'live duel ready handler failed');
      });
    });

    socket.on(LIVE_CLIENT_EVENTS.ANSWER, (...args: unknown[]) => {
      void handleSeatedAction(socket, args, 'answer').catch((error: unknown) => {
        logger.error({ err: error }, 'live duel answer handler failed');
      });
    });

    socket.on(LIVE_CLIENT_EVENTS.LEAVE, (...args: unknown[]) => {
      void handleSeatedAction(socket, args, 'leave').catch((error: unknown) => {
        logger.error({ err: error }, 'live duel leave handler failed');
      });
    });

    socket.on('disconnect', () => {
      void detachSocketFromDuel(socket).catch((error: unknown) => {
        logger.error({ err: error }, 'live duel disconnect handler failed');
      });
    });
  });

  return {
    onDuelCreated(state) {
      scheduleTimer(state.duelId, 'expiry', state.expiresAtMs);
    },

    async onSeatJoined(state) {
      await withDuelLock(state.duelId, async () => {
        const existing = await liveStateStore.get(state.duelId);
        if (!existing) {
          await liveStateStore.set(state);
          await applyEffects(state, [{ type: 'emit_lobby' }], {
            persistUpdatedState: false,
          });
          return;
        }

        if (existing.seat2 === null && state.seat2 !== null) {
          const reduced = reduceLiveEvent(existing, {
            type: 'seat_joined',
            userId: state.seat2.userId,
            name: state.seat2.name,
            nowMs: now().getTime(),
          });
          if (!reduced.error) {
            await applyEffects(reduced.state, reduced.effects, {
              persistUpdatedState: reduced.state !== existing,
            });
            return;
          }
        }

        await applyEffects(existing, [{ type: 'emit_lobby' }], {
          persistUpdatedState: false,
        });
      });
    },

    onDuelExpired(duelId) {
      return withDuelLock(duelId, () => {
        timers.cancelAllForDuel(duelId);
        notifyExpiredAndClear(duelId);
        return Promise.resolve();
      });
    },

    async recoverOnBoot() {
      const recovery = await liveService.recoverInProgressLiveDuelsOnBoot();
      for (const duel of recovery.survivingWaiting) {
        scheduleTimer(duel.id, 'expiry', duel.expiresAt.getTime());
      }
    },

    close() {
      timers.clearAll();
      socketsByDuel.clear();
      socketBindings.clear();
    },
  };
}
