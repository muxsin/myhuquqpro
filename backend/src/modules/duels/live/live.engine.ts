import { z } from 'zod';
import {
  DUEL_LIVE_COUNTDOWN_MS,
  DUEL_LIVE_NEXT_QUESTION_DELAY_MS,
  DUEL_LIVE_RECONNECT_WINDOW_MS,
  DUEL_LIVE_SECONDS_PER_QUESTION,
  DUEL_NAME_MAX_LENGTH,
} from '../../../core/config/duels.js';
import { I18N_OPTIONS_COUNT, i18nTextSchema } from '../../../core/db/types.js';
import { resolveDuelOutcome } from '../duels.outcome.js';
import { duelResultSchema, formatDuelDisplayName } from '../duels.schema.js';
import { livePhaseSchema, liveQuestionOptionsSchema, liveSeatNumberSchema } from './live.events.js';
import type {
  DuelCountdownEvent,
  DuelErrorEvent,
  DuelFinishedEvent,
  DuelFinishedSeat,
  DuelLobbyEvent,
  DuelLobbySeat,
  DuelOpponentStatusEvent,
  DuelProgressEvent,
  DuelProgressSeat,
  DuelQuestionEvent,
  DuelStateEvent,
  DuelStateSeat,
  LivePhase,
  LiveSeatNumber,
} from './live.events.js';
import type { LiveTimerKey } from './live.timers.js';

export const liveSeatAnswerSchema = z.object({
  choice: z
    .number()
    .int()
    .min(0)
    .max(I18N_OPTIONS_COUNT - 1),
  isCorrect: z.boolean(),
  elapsedMs: z.number().int().nonnegative(),
  answeredAtMs: z.number().int().nonnegative(),
});
export type LiveSeatAnswer = z.infer<typeof liveSeatAnswerSchema>;

export const liveQuestionSnapshotSchema = z.object({
  questionId: z.string().min(1),
  topicName: i18nTextSchema.nullable(),
  scenarioText: i18nTextSchema.nullable(),
  text: i18nTextSchema,
  options: liveQuestionOptionsSchema,
  correctIndex: z
    .number()
    .int()
    .min(0)
    .max(I18N_OPTIONS_COUNT - 1),
});
export type LiveQuestionSnapshot = z.infer<typeof liveQuestionSnapshotSchema>;

export const liveSeatStateSchema = z.object({
  seat: liveSeatNumberSchema,
  userId: z.string().min(1),
  name: z.string().max(DUEL_NAME_MAX_LENGTH),
  attemptId: z.string().nullable(),
  ready: z.boolean(),
  connected: z.boolean(),
  reconnectDeadlineMs: z.number().int().nonnegative().nullable(),
  answers: z.array(liveSeatAnswerSchema.nullable()),
  correctCount: z.number().int().nonnegative(),
  answeredCount: z.number().int().nonnegative(),
  durationMs: z.number().int().nonnegative().nullable(),
  result: duelResultSchema.nullable(),
});
export type LiveSeatState = z.infer<typeof liveSeatStateSchema>;

export const liveDuelStateSchema = z.object({
  duelId: z.string().min(1),
  slug: z.string().min(1),
  phase: livePhaseSchema,
  createdAtMs: z.number().int().nonnegative(),
  expiresAtMs: z.number().int().nonnegative(),
  countdownEndsAtMs: z.number().int().nonnegative().nullable(),
  currentIndex: z.number().int().nonnegative(),
  roundStartedAtMs: z.number().int().nonnegative().nullable(),
  roundEndsAtMs: z.number().int().nonnegative().nullable(),
  nextRoundAtMs: z.number().int().nonnegative().nullable(),
  finishedAtMs: z.number().int().nonnegative().nullable(),
  winnerSeat: liveSeatNumberSchema.nullable(),
  forfeitSeat: liveSeatNumberSchema.nullable(),
  finishReason: z.enum(['completed', 'forfeit', 'abandoned']).nullable(),
  questions: z.array(liveQuestionSnapshotSchema).min(1),
  seat1: liveSeatStateSchema,
  seat2: liveSeatStateSchema.nullable(),
});
export type LiveDuelState = z.infer<typeof liveDuelStateSchema>;

export type LiveEngineConfig = {
  countdownMs: number;
  roundMs: number;
  nextQuestionDelayMs: number;
  reconnectWindowMs: number;
};

export const DEFAULT_LIVE_ENGINE_CONFIG: LiveEngineConfig = {
  countdownMs: DUEL_LIVE_COUNTDOWN_MS,
  roundMs: DUEL_LIVE_SECONDS_PER_QUESTION * 1_000,
  nextQuestionDelayMs: DUEL_LIVE_NEXT_QUESTION_DELAY_MS,
  reconnectWindowMs: DUEL_LIVE_RECONNECT_WINDOW_MS,
};

export type LiveEngineEvent =
  | { type: 'seat_joined'; userId: string; name: string; nowMs: number }
  | { type: 'connect'; seat: LiveSeatNumber; nowMs: number }
  | { type: 'ready'; seat: LiveSeatNumber; nowMs: number }
  | { type: 'countdown_ended'; nowMs: number }
  | {
      type: 'answer';
      seat: LiveSeatNumber;
      questionIndex: number;
      choice: number;
      nowMs: number;
      answeredAtMs?: number;
    }
  | { type: 'round_timeout'; questionIndex: number; nowMs: number }
  | { type: 'next_round'; nowMs: number }
  | { type: 'disconnect'; seat: LiveSeatNumber; nowMs: number }
  | { type: 'reconnect_timeout'; seat: LiveSeatNumber; nowMs: number }
  | { type: 'leave'; seat: LiveSeatNumber; nowMs: number }
  | { type: 'waiting_expired'; nowMs: number };

export type LiveEffect =
  | { type: 'emit_lobby' }
  | { type: 'emit_countdown'; startsAtMs: number }
  | { type: 'emit_question'; questionIndex: number }
  | { type: 'emit_progress'; questionIndex: number; roundClosed: boolean }
  | {
      type: 'emit_opponent_status';
      targetSeat: LiveSeatNumber;
      subjectSeat: LiveSeatNumber;
      connected: boolean;
      reconnectDeadlineMs: number | null;
    }
  | { type: 'send_state'; seat: LiveSeatNumber }
  | { type: 'start_duel'; startedAtMs: number }
  | {
      type: 'persist_answer';
      seat: LiveSeatNumber;
      questionIndex: number;
      choice: number;
      isCorrect: boolean;
      answeredAtMs: number;
    }
  | {
      type: 'finish_duel';
      status: 'finished' | 'abandoned';
      reason: 'completed' | 'forfeit' | 'abandoned';
      winnerSeat: LiveSeatNumber | null;
      forfeitSeat: LiveSeatNumber | null;
      finishedAtMs: number;
    }
  | { type: 'emit_finished' }
  | { type: 'expire_duel'; finishedAtMs: number }
  | { type: 'schedule_timer'; key: LiveTimerKey; fireAtMs: number }
  | { type: 'cancel_timer'; key: LiveTimerKey }
  | { type: 'cancel_all_timers' };

export type LiveReduceResult = {
  state: LiveDuelState;
  effects: LiveEffect[];
  error?: DuelErrorEvent;
};

export type CreateInitialLiveStateParams = {
  duelId: string;
  slug: string;
  creatorId: string;
  creatorName: string;
  questions: readonly LiveQuestionSnapshot[];
  createdAtMs: number;
  expiresAtMs: number;
};

function createSeatState(
  seat: LiveSeatNumber,
  userId: string,
  name: string,
  questionCount: number,
): LiveSeatState {
  return {
    seat,
    userId,
    name: formatDuelDisplayName(name),
    attemptId: null,
    ready: false,
    connected: false,
    reconnectDeadlineMs: null,
    answers: Array.from({ length: questionCount }, () => null),
    correctCount: 0,
    answeredCount: 0,
    durationMs: null,
    result: null,
  };
}

export function createInitialLiveState(params: CreateInitialLiveStateParams): LiveDuelState {
  return {
    duelId: params.duelId,
    slug: params.slug,
    phase: 'lobby',
    createdAtMs: params.createdAtMs,
    expiresAtMs: params.expiresAtMs,
    countdownEndsAtMs: null,
    currentIndex: 0,
    roundStartedAtMs: null,
    roundEndsAtMs: null,
    nextRoundAtMs: null,
    finishedAtMs: null,
    winnerSeat: null,
    forfeitSeat: null,
    finishReason: null,
    questions: params.questions.map((q) => ({
      ...q,
      options: [q.options[0], q.options[1], q.options[2], q.options[3]],
    })),
    seat1: createSeatState(1, params.creatorId, params.creatorName, params.questions.length),
    seat2: null,
  };
}

function cloneState(state: LiveDuelState): LiveDuelState {
  return structuredClone(state);
}

function isTerminalPhase(phase: LivePhase): boolean {
  return phase === 'finished' || phase === 'expired' || phase === 'abandoned';
}

function isActivePhase(phase: LivePhase): boolean {
  return phase === 'countdown' || phase === 'question' || phase === 'between_rounds';
}

function reconnectTimerKey(seat: LiveSeatNumber): LiveTimerKey {
  return seat === 1 ? 'reconnect:1' : 'reconnect:2';
}

function getSeatState(state: LiveDuelState, seat: LiveSeatNumber): LiveSeatState | null {
  return seat === 1 ? state.seat1 : state.seat2;
}

function requireSeatState(state: LiveDuelState, seat: LiveSeatNumber): LiveSeatState {
  const target = getSeatState(state, seat);
  if (!target) {
    throw new Error(`Missing live duel seat ${seat}`);
  }
  return target;
}

function getOtherSeatState(state: LiveDuelState, seat: LiveSeatNumber): LiveSeatState | null {
  return seat === 1 ? state.seat2 : state.seat1;
}

function getSeatedList(state: LiveDuelState): LiveSeatState[] {
  return state.seat2 ? [state.seat1, state.seat2] : [state.seat1];
}

export function computeSeatDurationMs(seat: LiveSeatState, roundMs: number): number {
  let total = 0;
  for (const answer of seat.answers) {
    total += answer ? answer.elapsedMs : roundMs;
  }
  return total;
}

function reject(state: LiveDuelState, code: string, message: string): LiveReduceResult {
  return { state, effects: [], error: { code, message } };
}

function forfeitOrAbandon(
  nextState: LiveDuelState,
  leavingSeat: LiveSeatNumber,
  nowMs: number,
  config: LiveEngineConfig,
): LiveReduceResult {
  const leavingSeatState = getSeatState(nextState, leavingSeat);
  const otherSeatState = getOtherSeatState(nextState, leavingSeat);
  nextState.seat1.durationMs = computeSeatDurationMs(nextState.seat1, config.roundMs);
  if (nextState.seat2) {
    nextState.seat2.durationMs = computeSeatDurationMs(nextState.seat2, config.roundMs);
  }
  nextState.roundStartedAtMs = null;
  nextState.roundEndsAtMs = null;
  nextState.nextRoundAtMs = null;
  nextState.countdownEndsAtMs = null;
  nextState.finishedAtMs = nowMs;

  if (!otherSeatState?.connected) {
    nextState.phase = 'abandoned';
    nextState.finishReason = 'abandoned';
    nextState.winnerSeat = null;
    nextState.forfeitSeat = null;
    nextState.seat1.result = null;
    if (nextState.seat2) {
      nextState.seat2.result = null;
    }
    return {
      state: nextState,
      effects: [
        { type: 'cancel_all_timers' },
        {
          type: 'finish_duel',
          status: 'abandoned',
          reason: 'abandoned',
          winnerSeat: null,
          forfeitSeat: null,
          finishedAtMs: nowMs,
        },
        { type: 'emit_finished' },
      ],
    };
  }

  nextState.phase = 'finished';
  nextState.finishReason = 'forfeit';
  nextState.forfeitSeat = leavingSeat;
  nextState.winnerSeat = otherSeatState.seat;
  if (leavingSeatState) {
    leavingSeatState.result = 'lose';
  }
  otherSeatState.result = 'win';

  return {
    state: nextState,
    effects: [
      { type: 'cancel_all_timers' },
      {
        type: 'finish_duel',
        status: 'finished',
        reason: 'forfeit',
        winnerSeat: otherSeatState.seat,
        forfeitSeat: leavingSeat,
        finishedAtMs: nowMs,
      },
      { type: 'emit_finished' },
    ],
  };
}

function closeCurrentRound(
  nextState: LiveDuelState,
  nowMs: number,
  config: LiveEngineConfig,
  effects: LiveEffect[],
): LiveReduceResult {
  const closedIndex = nextState.currentIndex;
  effects.push({ type: 'cancel_timer', key: 'round_end' });
  effects.push({ type: 'emit_progress', questionIndex: closedIndex, roundClosed: true });

  nextState.roundStartedAtMs = null;
  nextState.roundEndsAtMs = null;

  const isLastRound = closedIndex >= nextState.questions.length - 1;
  if (!isLastRound) {
    const nextRoundAtMs = nowMs + config.nextQuestionDelayMs;
    nextState.phase = 'between_rounds';
    nextState.nextRoundAtMs = nextRoundAtMs;
    effects.push({ type: 'schedule_timer', key: 'next_round', fireAtMs: nextRoundAtMs });
    return { state: nextState, effects };
  }

  nextState.phase = 'finished';
  nextState.finishReason = 'completed';
  nextState.finishedAtMs = nowMs;
  nextState.forfeitSeat = null;

  const seat1Duration = computeSeatDurationMs(nextState.seat1, config.roundMs);
  nextState.seat1.durationMs = seat1Duration;

  if (!nextState.seat2) {
    nextState.winnerSeat = 1;
    nextState.seat1.result = 'win';
  } else {
    const seat2Duration = computeSeatDurationMs(nextState.seat2, config.roundMs);
    nextState.seat2.durationMs = seat2Duration;
    const outcome = resolveDuelOutcome(
      {
        userId: nextState.seat1.userId,
        correctCount: nextState.seat1.correctCount,
        durationMs: seat1Duration,
      },
      {
        userId: nextState.seat2.userId,
        correctCount: nextState.seat2.correctCount,
        durationMs: seat2Duration,
      },
    );
    nextState.seat1.result = outcome.seat1Result;
    nextState.seat2.result = outcome.seat2Result;
    nextState.winnerSeat =
      outcome.winnerId === nextState.seat1.userId
        ? 1
        : outcome.winnerId === nextState.seat2.userId
          ? 2
          : null;
  }

  effects.push({ type: 'cancel_all_timers' });
  effects.push({
    type: 'finish_duel',
    status: 'finished',
    reason: 'completed',
    winnerSeat: nextState.winnerSeat,
    forfeitSeat: null,
    finishedAtMs: nowMs,
  });
  effects.push({ type: 'emit_finished' });
  return { state: nextState, effects };
}

function handleAnswer(
  state: LiveDuelState,
  event: Extract<LiveEngineEvent, { type: 'answer' }>,
  config: LiveEngineConfig,
): LiveReduceResult {
  if (
    state.phase !== 'question' ||
    state.roundStartedAtMs === null ||
    state.roundEndsAtMs === null
  ) {
    return reject(state, 'CONFLICT', 'No active question round');
  }
  if (event.questionIndex !== state.currentIndex) {
    return reject(state, 'VALIDATION_ERROR', 'Answer does not match current question');
  }
  const answeredAtMs = event.answeredAtMs ?? event.nowMs;
  if (answeredAtMs > state.roundEndsAtMs) {
    return reject(state, 'ROUND_EXPIRED', 'Round time has expired');
  }
  if (!Number.isInteger(event.choice) || event.choice < 0 || event.choice >= I18N_OPTIONS_COUNT) {
    return reject(state, 'VALIDATION_ERROR', 'Invalid choice');
  }

  const existingSeat = getSeatState(state, event.seat);
  if (!existingSeat) {
    return reject(state, 'FORBIDDEN', 'Seat is not occupied');
  }
  if (existingSeat.answers[event.questionIndex] !== null) {
    return reject(state, 'ALREADY_ANSWERED', 'Question already answered');
  }

  const question = state.questions[event.questionIndex];
  if (!question) {
    return reject(state, 'INTERNAL', 'Question not found');
  }

  const roundStartedAtMs = state.roundStartedAtMs;
  const nextState = cloneState(state);
  const seatState = requireSeatState(nextState, event.seat);
  const elapsedMs = Math.max(
    0,
    Math.min(config.roundMs, Math.round(answeredAtMs - roundStartedAtMs)),
  );
  const isCorrect = question.correctIndex === event.choice;

  seatState.answers[event.questionIndex] = {
    choice: event.choice,
    isCorrect,
    elapsedMs,
    answeredAtMs,
  };
  seatState.answeredCount += 1;
  if (isCorrect) {
    seatState.correctCount += 1;
  }

  const effects: LiveEffect[] = [
    {
      type: 'persist_answer',
      seat: event.seat,
      questionIndex: event.questionIndex,
      choice: event.choice,
      isCorrect,
      answeredAtMs,
    },
  ];

  const bothAnswered =
    nextState.seat1.answers[event.questionIndex] !== null &&
    nextState.seat2 !== null &&
    nextState.seat2.answers[event.questionIndex] !== null;

  if (!bothAnswered) {
    effects.push({ type: 'emit_progress', questionIndex: event.questionIndex, roundClosed: false });
    return { state: nextState, effects };
  }

  return closeCurrentRound(nextState, event.nowMs, config, effects);
}

export function reduceLiveEvent(
  state: LiveDuelState,
  event: LiveEngineEvent,
  config: LiveEngineConfig = DEFAULT_LIVE_ENGINE_CONFIG,
): LiveReduceResult {
  switch (event.type) {
    case 'seat_joined': {
      if (state.phase !== 'lobby') {
        return reject(state, 'CONFLICT', 'Duel is not accepting players');
      }
      if (state.seat2 !== null) {
        return reject(state, 'CONFLICT', 'Duel seat is already taken');
      }
      if (event.userId === state.seat1.userId) {
        return reject(state, 'FORBIDDEN', 'Creator cannot join their own duel');
      }
      const nextState = cloneState(state);
      nextState.seat2 = createSeatState(2, event.userId, event.name, nextState.questions.length);
      return { state: nextState, effects: [{ type: 'emit_lobby' }] };
    }

    case 'connect': {
      const existingSeat = getSeatState(state, event.seat);
      if (!existingSeat) {
        return reject(state, 'FORBIDDEN', 'Seat is not occupied');
      }
      if (isTerminalPhase(state.phase)) {
        return { state, effects: [{ type: 'send_state', seat: event.seat }] };
      }

      const nextState = cloneState(state);
      const seatState = requireSeatState(nextState, event.seat);
      if (
        isActivePhase(nextState.phase) &&
        !seatState.connected &&
        seatState.reconnectDeadlineMs !== null &&
        event.nowMs > seatState.reconnectDeadlineMs
      ) {
        return forfeitOrAbandon(nextState, event.seat, event.nowMs, config);
      }

      const wasDisconnected = !seatState.connected;
      seatState.connected = true;
      seatState.reconnectDeadlineMs = null;

      if (nextState.phase === 'lobby') {
        return {
          state: nextState,
          effects: [{ type: 'send_state', seat: event.seat }, { type: 'emit_lobby' }],
        };
      }

      const effects: LiveEffect[] = [
        { type: 'cancel_timer', key: reconnectTimerKey(event.seat) },
        { type: 'send_state', seat: event.seat },
      ];
      const otherSeat = getOtherSeatState(nextState, event.seat);
      if (wasDisconnected && otherSeat?.connected) {
        effects.push({
          type: 'emit_opponent_status',
          targetSeat: otherSeat.seat,
          subjectSeat: event.seat,
          connected: true,
          reconnectDeadlineMs: null,
        });
      }
      return { state: nextState, effects };
    }

    case 'ready': {
      const existingSeat = getSeatState(state, event.seat);
      if (!existingSeat) {
        return reject(state, 'FORBIDDEN', 'Seat is not occupied');
      }
      if (state.phase !== 'lobby') {
        return reject(state, 'CONFLICT', 'Duel is no longer in the lobby');
      }

      const nextState = cloneState(state);
      const seatState = requireSeatState(nextState, event.seat);
      seatState.ready = true;

      if (nextState.seat2 !== null && nextState.seat1.ready && nextState.seat2.ready) {
        const startsAtMs = event.nowMs + config.countdownMs;
        nextState.phase = 'countdown';
        nextState.countdownEndsAtMs = startsAtMs;
        return {
          state: nextState,
          effects: [
            { type: 'cancel_timer', key: 'expiry' },
            { type: 'emit_lobby' },
            { type: 'emit_countdown', startsAtMs },
            { type: 'schedule_timer', key: 'countdown', fireAtMs: startsAtMs },
          ],
        };
      }

      return { state: nextState, effects: [{ type: 'emit_lobby' }] };
    }

    case 'countdown_ended': {
      if (state.phase !== 'countdown') {
        return { state, effects: [] };
      }
      const nextState = cloneState(state);
      const roundEndsAtMs = event.nowMs + config.roundMs;
      nextState.phase = 'question';
      nextState.currentIndex = 0;
      nextState.countdownEndsAtMs = null;
      nextState.roundStartedAtMs = event.nowMs;
      nextState.roundEndsAtMs = roundEndsAtMs;
      return {
        state: nextState,
        effects: [
          { type: 'start_duel', startedAtMs: event.nowMs },
          { type: 'emit_question', questionIndex: 0 },
          { type: 'schedule_timer', key: 'round_end', fireAtMs: roundEndsAtMs },
        ],
      };
    }

    case 'answer':
      return handleAnswer(state, event, config);

    case 'round_timeout': {
      if (state.phase !== 'question' || event.questionIndex !== state.currentIndex) {
        return { state, effects: [] };
      }
      return closeCurrentRound(cloneState(state), event.nowMs, config, []);
    }

    case 'next_round': {
      if (state.phase !== 'between_rounds') {
        return { state, effects: [] };
      }
      const nextIndex = state.currentIndex + 1;
      if (nextIndex >= state.questions.length) {
        return { state, effects: [] };
      }
      const nextState = cloneState(state);
      const roundEndsAtMs = event.nowMs + config.roundMs;
      nextState.phase = 'question';
      nextState.currentIndex = nextIndex;
      nextState.nextRoundAtMs = null;
      nextState.roundStartedAtMs = event.nowMs;
      nextState.roundEndsAtMs = roundEndsAtMs;
      return {
        state: nextState,
        effects: [
          { type: 'emit_question', questionIndex: nextIndex },
          { type: 'schedule_timer', key: 'round_end', fireAtMs: roundEndsAtMs },
        ],
      };
    }

    case 'disconnect': {
      if (isTerminalPhase(state.phase)) {
        return { state, effects: [] };
      }
      const existingSeat = getSeatState(state, event.seat);
      if (!existingSeat) {
        return reject(state, 'FORBIDDEN', 'Seat is not occupied');
      }
      const nextState = cloneState(state);
      const seatState = requireSeatState(nextState, event.seat);
      seatState.connected = false;

      if (nextState.phase === 'lobby') {
        seatState.ready = false;
        return { state: nextState, effects: [{ type: 'emit_lobby' }] };
      }

      const reconnectDeadlineMs = event.nowMs + config.reconnectWindowMs;
      seatState.reconnectDeadlineMs = reconnectDeadlineMs;
      const effects: LiveEffect[] = [
        {
          type: 'schedule_timer',
          key: reconnectTimerKey(event.seat),
          fireAtMs: reconnectDeadlineMs,
        },
      ];
      const otherSeat = getOtherSeatState(nextState, event.seat);
      if (otherSeat?.connected) {
        effects.push({
          type: 'emit_opponent_status',
          targetSeat: otherSeat.seat,
          subjectSeat: event.seat,
          connected: false,
          reconnectDeadlineMs,
        });
      }
      return { state: nextState, effects };
    }

    case 'reconnect_timeout': {
      if (!isActivePhase(state.phase)) {
        return { state, effects: [] };
      }
      const existingSeat = getSeatState(state, event.seat);
      if (
        !existingSeat ||
        existingSeat.connected ||
        existingSeat.reconnectDeadlineMs === null ||
        event.nowMs < existingSeat.reconnectDeadlineMs
      ) {
        return { state, effects: [] };
      }
      return forfeitOrAbandon(cloneState(state), event.seat, event.nowMs, config);
    }

    case 'leave': {
      if (isTerminalPhase(state.phase)) {
        return reject(state, 'CONFLICT', 'Duel has already ended');
      }
      const existingSeat = getSeatState(state, event.seat);
      if (!existingSeat) {
        return reject(state, 'FORBIDDEN', 'Seat is not occupied');
      }
      const nextState = cloneState(state);
      const seatState = requireSeatState(nextState, event.seat);
      seatState.connected = false;

      if (nextState.phase === 'lobby') {
        nextState.phase = 'abandoned';
        nextState.finishReason = 'abandoned';
        nextState.finishedAtMs = event.nowMs;
        nextState.winnerSeat = null;
        nextState.forfeitSeat = null;
        return {
          state: nextState,
          effects: [
            { type: 'cancel_all_timers' },
            {
              type: 'finish_duel',
              status: 'abandoned',
              reason: 'abandoned',
              winnerSeat: null,
              forfeitSeat: null,
              finishedAtMs: event.nowMs,
            },
            { type: 'emit_finished' },
          ],
        };
      }

      return forfeitOrAbandon(nextState, event.seat, event.nowMs, config);
    }

    case 'waiting_expired': {
      if (state.phase !== 'lobby' || event.nowMs < state.expiresAtMs) {
        return { state, effects: [] };
      }
      const nextState = cloneState(state);
      nextState.phase = 'expired';
      nextState.finishedAtMs = event.nowMs;
      return {
        state: nextState,
        effects: [
          { type: 'cancel_all_timers' },
          { type: 'expire_duel', finishedAtMs: event.nowMs },
        ],
      };
    }
  }
}

export function buildLobbyEvent(
  state: LiveDuelState,
  forSeat: LiveSeatNumber,
  nowMs: number,
): DuelLobbyEvent {
  const seats: DuelLobbySeat[] = getSeatedList(state).map((seat) => ({
    seat: seat.seat,
    name: seat.name,
    ready: seat.ready,
    connected: seat.connected,
  }));

  return {
    slug: state.slug,
    mySeat: forSeat,
    expiresAt: new Date(state.expiresAtMs).toISOString(),
    serverNow: new Date(nowMs).toISOString(),
    seats,
  };
}

export function buildCountdownEvent(state: LiveDuelState, nowMs: number): DuelCountdownEvent {
  return {
    slug: state.slug,
    startsAt: new Date(state.countdownEndsAtMs ?? nowMs).toISOString(),
    serverNow: new Date(nowMs).toISOString(),
  };
}

export function buildQuestionEvent(
  state: LiveDuelState,
  questionIndex: number,
  nowMs: number,
): DuelQuestionEvent {
  const question = state.questions[questionIndex];
  if (!question) {
    throw new Error(`Invalid live duel question index: ${questionIndex}`);
  }
  return {
    slug: state.slug,
    index: questionIndex,
    total: state.questions.length,
    topicName: question.topicName,
    scenarioText: question.scenarioText,
    text: question.text,
    options: [question.options[0], question.options[1], question.options[2], question.options[3]],
    endsAt: new Date(state.roundEndsAtMs ?? nowMs).toISOString(),
    serverNow: new Date(nowMs).toISOString(),
  };
}

export function buildProgressEvent(
  state: LiveDuelState,
  questionIndex: number,
  roundClosed: boolean,
): DuelProgressEvent {
  const seats: DuelProgressSeat[] = getSeatedList(state).map((seat) => ({
    seat: seat.seat,
    name: seat.name,
    answeredCount: seat.answeredCount,
    score: seat.correctCount,
    answeredThisRound: seat.answers[questionIndex] !== null,
    connected: seat.connected,
  }));

  return {
    slug: state.slug,
    questionIndex,
    roundClosed,
    seats,
  };
}

export function buildOpponentStatusEvent(
  state: LiveDuelState,
  subjectSeat: LiveSeatNumber,
  nowMs: number,
): DuelOpponentStatusEvent {
  const seatState = getSeatState(state, subjectSeat);
  return {
    slug: state.slug,
    seat: subjectSeat,
    connected: seatState?.connected ?? false,
    reconnectBy:
      seatState?.reconnectDeadlineMs !== null && seatState?.reconnectDeadlineMs !== undefined
        ? new Date(seatState.reconnectDeadlineMs).toISOString()
        : null,
    serverNow: new Date(nowMs).toISOString(),
  };
}

export function buildFinishedEvent(
  state: LiveDuelState,
  forSeat: LiveSeatNumber,
  roundMs: number = DEFAULT_LIVE_ENGINE_CONFIG.roundMs,
): DuelFinishedEvent {
  const mySeatState = getSeatState(state, forSeat);
  const status = state.phase === 'abandoned' ? 'abandoned' : 'finished';
  const reason = state.finishReason ?? (status === 'abandoned' ? 'abandoned' : 'completed');

  const seats: DuelFinishedSeat[] = getSeatedList(state).map((seat) => ({
    seat: seat.seat,
    name: seat.name,
    correctCount: seat.correctCount,
    durationMs: seat.durationMs ?? computeSeatDurationMs(seat, roundMs),
    result: seat.result,
  }));

  return {
    slug: state.slug,
    status,
    reason,
    winnerSeat: state.winnerSeat,
    forfeitSeat: state.forfeitSeat,
    finishedAt: new Date(state.finishedAtMs ?? state.createdAtMs).toISOString(),
    myAttemptId: mySeatState?.attemptId ?? null,
    seats,
  };
}

export function buildStateEvent(
  state: LiveDuelState,
  forSeat: LiveSeatNumber,
  nowMs: number,
  roundMs: number = DEFAULT_LIVE_ENGINE_CONFIG.roundMs,
): DuelStateEvent {
  const mySeatState = getSeatState(state, forSeat);
  const activeQuestionIndex =
    state.phase === 'question' || state.phase === 'between_rounds' ? state.currentIndex : null;
  const question =
    state.phase === 'question' ? buildQuestionEvent(state, state.currentIndex, nowMs) : null;
  const myChoice =
    state.phase === 'question' && mySeatState
      ? (mySeatState.answers[state.currentIndex]?.choice ?? null)
      : null;

  const seats: DuelStateSeat[] = getSeatedList(state).map((seat) => ({
    seat: seat.seat,
    name: seat.name,
    ready: seat.ready,
    connected: seat.connected,
    reconnectBy:
      seat.reconnectDeadlineMs !== null ? new Date(seat.reconnectDeadlineMs).toISOString() : null,
    answeredCount: seat.answeredCount,
    score: seat.correctCount,
    answeredThisRound:
      activeQuestionIndex !== null ? seat.answers[activeQuestionIndex] !== null : false,
  }));

  const finished =
    state.phase === 'finished' || state.phase === 'abandoned'
      ? buildFinishedEvent(state, forSeat, roundMs)
      : null;

  return {
    slug: state.slug,
    phase: state.phase,
    mySeat: forSeat,
    total: state.questions.length,
    questionIndex: activeQuestionIndex,
    question,
    myChoice,
    startsAt:
      state.phase === 'countdown' && state.countdownEndsAtMs !== null
        ? new Date(state.countdownEndsAtMs).toISOString()
        : null,
    nextRoundAt:
      state.phase === 'between_rounds' && state.nextRoundAtMs !== null
        ? new Date(state.nextRoundAtMs).toISOString()
        : null,
    expiresAt: new Date(state.expiresAtMs).toISOString(),
    serverNow: new Date(nowMs).toISOString(),
    seats,
    finished,
  };
}
