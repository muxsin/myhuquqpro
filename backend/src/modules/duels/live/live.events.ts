import { z } from 'zod';
import { DUEL_NAME_MAX_LENGTH, DUEL_QUESTION_COUNT } from '../../../core/config/duels.js';
import { I18N_OPTIONS_COUNT, i18nTextSchema } from '../../../core/db/types.js';
import { duelResultSchema, duelSlugParamsSchema } from '../duels.schema.js';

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

export const liveSeatNumberSchema = z.union([z.literal(1), z.literal(2)]);
export type LiveSeatNumber = z.infer<typeof liveSeatNumberSchema>;

export const livePhaseSchema = z.enum([
  'lobby',
  'countdown',
  'question',
  'between_rounds',
  'finished',
  'expired',
  'abandoned',
]);
export type LivePhase = z.infer<typeof livePhaseSchema>;

export const liveQuestionOptionsSchema = z.tuple([
  i18nTextSchema,
  i18nTextSchema,
  i18nTextSchema,
  i18nTextSchema,
]);
export type LiveQuestionOptions = z.infer<typeof liveQuestionOptionsSchema>;

export const duelJoinPayloadSchema = z
  .object({
    slug: duelSlugParamsSchema.shape.slug,
  })
  .strict();
export type DuelJoinPayload = z.infer<typeof duelJoinPayloadSchema>;

export const duelReadyPayloadSchema = z.object({}).strict().optional();
export type DuelReadyPayload = z.infer<typeof duelReadyPayloadSchema>;

export const duelAnswerPayloadSchema = z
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
      .max(I18N_OPTIONS_COUNT - 1),
  })
  .strict();
export type DuelAnswerPayload = z.infer<typeof duelAnswerPayloadSchema>;

export const duelLeavePayloadSchema = z.object({}).strict().optional();
export type DuelLeavePayload = z.infer<typeof duelLeavePayloadSchema>;

export const duelErrorEventSchema = z
  .object({
    code: z.string().min(1),
    message: z.string().min(1),
  })
  .strict();
export type DuelErrorEvent = z.infer<typeof duelErrorEventSchema>;

export const socketAckSchema = z.union([
  z.object({ ok: z.literal(true) }).strict(),
  z.object({ ok: z.literal(false), error: duelErrorEventSchema }).strict(),
]);
export type SocketAck = z.infer<typeof socketAckSchema>;

export const duelLobbySeatSchema = z
  .object({
    seat: liveSeatNumberSchema,
    name: z.string().max(DUEL_NAME_MAX_LENGTH),
    ready: z.boolean(),
    connected: z.boolean(),
  })
  .strict();
export type DuelLobbySeat = z.infer<typeof duelLobbySeatSchema>;

export const duelLobbyEventSchema = z
  .object({
    slug: z.string().min(1),
    mySeat: liveSeatNumberSchema,
    expiresAt: z.string(),
    serverNow: z.string(),
    seats: z.array(duelLobbySeatSchema),
  })
  .strict();
export type DuelLobbyEvent = z.infer<typeof duelLobbyEventSchema>;

export const duelCountdownEventSchema = z
  .object({
    slug: z.string().min(1),
    startsAt: z.string(),
    serverNow: z.string(),
  })
  .strict();
export type DuelCountdownEvent = z.infer<typeof duelCountdownEventSchema>;

export const duelQuestionEventSchema = z
  .object({
    slug: z.string().min(1),
    index: z
      .number()
      .int()
      .min(0)
      .max(DUEL_QUESTION_COUNT - 1),
    total: z.number().int().positive(),
    topicName: i18nTextSchema.nullable(),
    scenarioText: i18nTextSchema.nullable(),
    text: i18nTextSchema,
    options: liveQuestionOptionsSchema,
    endsAt: z.string(),
    serverNow: z.string(),
  })
  .strict();
export type DuelQuestionEvent = z.infer<typeof duelQuestionEventSchema>;

export const duelProgressSeatSchema = z
  .object({
    seat: liveSeatNumberSchema,
    name: z.string().max(DUEL_NAME_MAX_LENGTH),
    answeredCount: z.number().int().nonnegative(),
    score: z.number().int().nonnegative(),
    answeredThisRound: z.boolean(),
    connected: z.boolean(),
  })
  .strict();
export type DuelProgressSeat = z.infer<typeof duelProgressSeatSchema>;

export const duelProgressEventSchema = z
  .object({
    slug: z.string().min(1),
    questionIndex: z
      .number()
      .int()
      .min(0)
      .max(DUEL_QUESTION_COUNT - 1),
    roundClosed: z.boolean(),
    seats: z.array(duelProgressSeatSchema),
  })
  .strict();
export type DuelProgressEvent = z.infer<typeof duelProgressEventSchema>;

export const duelOpponentStatusEventSchema = z
  .object({
    slug: z.string().min(1),
    seat: liveSeatNumberSchema,
    connected: z.boolean(),
    reconnectBy: z.string().nullable(),
    serverNow: z.string(),
  })
  .strict();
export type DuelOpponentStatusEvent = z.infer<typeof duelOpponentStatusEventSchema>;

export const duelFinishedSeatSchema = z
  .object({
    seat: liveSeatNumberSchema,
    name: z.string().max(DUEL_NAME_MAX_LENGTH),
    correctCount: z.number().int().nonnegative(),
    durationMs: z.number().int().nonnegative(),
    result: duelResultSchema.nullable(),
  })
  .strict();
export type DuelFinishedSeat = z.infer<typeof duelFinishedSeatSchema>;

export const duelFinishedEventSchema = z
  .object({
    slug: z.string().min(1),
    status: z.enum(['finished', 'abandoned']),
    reason: z.enum(['completed', 'forfeit', 'abandoned']),
    winnerSeat: liveSeatNumberSchema.nullable(),
    forfeitSeat: liveSeatNumberSchema.nullable(),
    finishedAt: z.string(),
    myAttemptId: z.string().nullable(),
    seats: z.array(duelFinishedSeatSchema),
  })
  .strict();
export type DuelFinishedEvent = z.infer<typeof duelFinishedEventSchema>;

export const duelStateSeatSchema = z
  .object({
    seat: liveSeatNumberSchema,
    name: z.string().max(DUEL_NAME_MAX_LENGTH),
    ready: z.boolean(),
    connected: z.boolean(),
    reconnectBy: z.string().nullable(),
    answeredCount: z.number().int().nonnegative(),
    score: z.number().int().nonnegative(),
    answeredThisRound: z.boolean(),
  })
  .strict();
export type DuelStateSeat = z.infer<typeof duelStateSeatSchema>;

export const duelStateEventSchema = z
  .object({
    slug: z.string().min(1),
    phase: livePhaseSchema,
    mySeat: liveSeatNumberSchema,
    total: z.number().int().positive(),
    questionIndex: z
      .number()
      .int()
      .min(0)
      .max(DUEL_QUESTION_COUNT - 1)
      .nullable(),
    question: duelQuestionEventSchema.nullable(),
    myChoice: z
      .number()
      .int()
      .min(0)
      .max(I18N_OPTIONS_COUNT - 1)
      .nullable(),
    startsAt: z.string().nullable(),
    nextRoundAt: z.string().nullable(),
    expiresAt: z.string(),
    serverNow: z.string(),
    seats: z.array(duelStateSeatSchema),
    finished: duelFinishedEventSchema.nullable(),
  })
  .strict();
export type DuelStateEvent = z.infer<typeof duelStateEventSchema>;
