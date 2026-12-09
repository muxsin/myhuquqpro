import { z } from 'zod';
import { DUEL_NAME_MAX_LENGTH, DUEL_QUESTION_COUNT, DUEL_SLUG_RE } from '@/shared/config';
import { I18nTextSchema } from '@/shared/lib';
import { DuelResultSchema } from './schemas';

const LIVE_OPTIONS_COUNT = 4;

export const LIVE_CLIENT_EVENTS = {
  JOIN: 'duel:join',
  READY: 'duel:ready',
  ANSWER: 'duel:answer',
  LEAVE: 'duel:leave',
} as const;

export const LIVE_SERVER_EVENTS = {
  LOBBY: 'duel:lobby',
  COUNTDOWN: 'duel:countdown',
  QUESTION: 'duel:question',
  PROGRESS: 'duel:progress',
  OPPONENT_STATUS: 'duel:opponent-status',
  STATE: 'duel:state',
  FINISHED: 'duel:finished',
  ERROR: 'duel:error',
} as const;

export const LiveSeatNumberSchema = z.union([z.literal(1), z.literal(2)]);
export type LiveSeatNumber = z.infer<typeof LiveSeatNumberSchema>;

export const LivePhaseSchema = z.enum([
  'lobby',
  'countdown',
  'question',
  'between_rounds',
  'finished',
  'expired',
  'abandoned',
]);
export type LivePhase = z.infer<typeof LivePhaseSchema>;

export const LiveQuestionOptionsSchema = z.tuple([
  I18nTextSchema,
  I18nTextSchema,
  I18nTextSchema,
  I18nTextSchema,
]);
export type LiveQuestionOptions = z.infer<typeof LiveQuestionOptionsSchema>;

export const DuelJoinPayloadSchema = z
  .object({
    slug: z.string().trim().regex(DUEL_SLUG_RE),
  })
  .strict();
export type DuelJoinPayload = z.infer<typeof DuelJoinPayloadSchema>;

export const DuelReadyPayloadSchema = z.object({}).strict().optional();
export type DuelReadyPayload = z.infer<typeof DuelReadyPayloadSchema>;

export const DuelAnswerPayloadSchema = z
  .object({
    questionIndex: z
      .number()
      .int()
      .min(0)
      .max(DUEL_QUESTION_COUNT - 1),
    choice: z
      .number()
      .int()
      .min(0)
      .max(LIVE_OPTIONS_COUNT - 1),
  })
  .strict();
export type DuelAnswerPayload = z.infer<typeof DuelAnswerPayloadSchema>;

export const DuelLeavePayloadSchema = z.object({}).strict().optional();
export type DuelLeavePayload = z.infer<typeof DuelLeavePayloadSchema>;

export const DuelErrorEventSchema = z
  .object({
    code: z.string().min(1),
    message: z.string().min(1),
  })
  .strict();
export type DuelErrorEvent = z.infer<typeof DuelErrorEventSchema>;

export const SocketAckSchema = z.union([
  z.object({ ok: z.literal(true) }).strict(),
  z.object({ ok: z.literal(false), error: DuelErrorEventSchema }).strict(),
]);
export type SocketAck = z.infer<typeof SocketAckSchema>;

export const DuelLobbySeatSchema = z
  .object({
    seat: LiveSeatNumberSchema,
    name: z.string().max(DUEL_NAME_MAX_LENGTH),
    ready: z.boolean(),
    connected: z.boolean(),
  })
  .strict();
export type DuelLobbySeat = z.infer<typeof DuelLobbySeatSchema>;

export const DuelLobbyEventSchema = z
  .object({
    slug: z.string().min(1),
    mySeat: LiveSeatNumberSchema,
    expiresAt: z.string(),
    serverNow: z.string(),
    seats: z.array(DuelLobbySeatSchema),
  })
  .strict();
export type DuelLobbyEvent = z.infer<typeof DuelLobbyEventSchema>;

export const DuelCountdownEventSchema = z
  .object({
    slug: z.string().min(1),
    startsAt: z.string(),
    serverNow: z.string(),
  })
  .strict();
export type DuelCountdownEvent = z.infer<typeof DuelCountdownEventSchema>;

export const DuelQuestionEventSchema = z
  .object({
    slug: z.string().min(1),
    index: z
      .number()
      .int()
      .min(0)
      .max(DUEL_QUESTION_COUNT - 1),
    total: z.number().int().positive(),
    topicName: I18nTextSchema.nullable(),
    scenarioText: I18nTextSchema.nullable(),
    text: I18nTextSchema,
    options: LiveQuestionOptionsSchema,
    endsAt: z.string(),
    serverNow: z.string(),
  })
  .strict();
export type DuelQuestionEvent = z.infer<typeof DuelQuestionEventSchema>;

export const DuelProgressSeatSchema = z
  .object({
    seat: LiveSeatNumberSchema,
    name: z.string().max(DUEL_NAME_MAX_LENGTH),
    answeredCount: z.number().int().nonnegative(),
    score: z.number().int().nonnegative(),
    answeredThisRound: z.boolean(),
    connected: z.boolean(),
  })
  .strict();
export type DuelProgressSeat = z.infer<typeof DuelProgressSeatSchema>;

export const DuelProgressEventSchema = z
  .object({
    slug: z.string().min(1),
    questionIndex: z
      .number()
      .int()
      .min(0)
      .max(DUEL_QUESTION_COUNT - 1),
    roundClosed: z.boolean(),
    seats: z.array(DuelProgressSeatSchema),
  })
  .strict();
export type DuelProgressEvent = z.infer<typeof DuelProgressEventSchema>;

export const DuelOpponentStatusEventSchema = z
  .object({
    slug: z.string().min(1),
    seat: LiveSeatNumberSchema,
    connected: z.boolean(),
    reconnectBy: z.string().nullable(),
    serverNow: z.string(),
  })
  .strict();
export type DuelOpponentStatusEvent = z.infer<typeof DuelOpponentStatusEventSchema>;

export const DuelFinishedSeatSchema = z
  .object({
    seat: LiveSeatNumberSchema,
    name: z.string().max(DUEL_NAME_MAX_LENGTH),
    correctCount: z.number().int().nonnegative(),
    durationMs: z.number().int().nonnegative(),
    result: DuelResultSchema.nullable(),
  })
  .strict();
export type DuelFinishedSeat = z.infer<typeof DuelFinishedSeatSchema>;

export const DuelFinishedEventSchema = z
  .object({
    slug: z.string().min(1),
    status: z.enum(['finished', 'abandoned']),
    reason: z.enum(['completed', 'forfeit', 'abandoned']),
    winnerSeat: LiveSeatNumberSchema.nullable(),
    forfeitSeat: LiveSeatNumberSchema.nullable(),
    finishedAt: z.string(),
    myAttemptId: z.string().nullable(),
    seats: z.array(DuelFinishedSeatSchema),
  })
  .strict();
export type DuelFinishedEvent = z.infer<typeof DuelFinishedEventSchema>;

export const DuelStateSeatSchema = z
  .object({
    seat: LiveSeatNumberSchema,
    name: z.string().max(DUEL_NAME_MAX_LENGTH),
    ready: z.boolean(),
    connected: z.boolean(),
    reconnectBy: z.string().nullable(),
    answeredCount: z.number().int().nonnegative(),
    score: z.number().int().nonnegative(),
    answeredThisRound: z.boolean(),
  })
  .strict();
export type DuelStateSeat = z.infer<typeof DuelStateSeatSchema>;

export const DuelStateEventSchema = z
  .object({
    slug: z.string().min(1),
    phase: LivePhaseSchema,
    mySeat: LiveSeatNumberSchema,
    total: z.number().int().positive(),
    questionIndex: z
      .number()
      .int()
      .min(0)
      .max(DUEL_QUESTION_COUNT - 1)
      .nullable(),
    question: DuelQuestionEventSchema.nullable(),
    myChoice: z
      .number()
      .int()
      .min(0)
      .max(LIVE_OPTIONS_COUNT - 1)
      .nullable(),
    startsAt: z.string().nullable(),
    nextRoundAt: z.string().nullable(),
    expiresAt: z.string(),
    serverNow: z.string(),
    seats: z.array(DuelStateSeatSchema),
    finished: DuelFinishedEventSchema.nullable(),
  })
  .strict();
export type DuelStateEvent = z.infer<typeof DuelStateEventSchema>;
