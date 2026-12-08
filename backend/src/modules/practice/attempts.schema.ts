import { z } from 'zod';
import { ATTEMPT_GRADES } from '../../core/attempts/policy.js';
import { TIMER_CHOICES } from '../../core/config/constants.js';
import type { TimerChoice } from '../../core/config/constants.js';
import { i18nTextSchema } from '../../core/db/types.js';

export const attemptKindSchema = z.enum([
  'demo',
  'practice',
  'exam',
  'notebook',
  'course_s2',
  'course_s3',
  'duel',
  'legal_en',
]);

export const attemptSourceSchema = z.enum(['wrong', 'saved']);

export const attemptTimerMinutesSchema = z
  .number()
  .int()
  .refine((value): value is TimerChoice => (TIMER_CHOICES as readonly number[]).includes(value), {
    error: 'Invalid timerMinutes choice',
  });

export const createAttemptBodySchema = z.object({
  kind: attemptKindSchema,
  topicId: z.string().trim().min(1).max(64).optional(),
  timerMinutes: attemptTimerMinutesSchema.optional(),
  source: attemptSourceSchema.optional(),
  retryOf: z.uuid().optional(),
});

export type CreateAttemptBody = z.infer<typeof createAttemptBodySchema>;

export const attemptIdParamsSchema = z.object({
  id: z.uuid(),
});

export type AttemptIdParams = z.infer<typeof attemptIdParamsSchema>;

export const mcqAnswerSchema = z.object({
  selectedIndex: z.number().int().min(0).max(3),
});

export const openAnswerSchema = z.object({
  text: z.string().trim().min(1).max(1_000),
});

export const attemptAnswerSchema = z.union([mcqAnswerSchema, openAnswerSchema]);

export type McqAnswer = z.infer<typeof mcqAnswerSchema>;
export type OpenAnswer = z.infer<typeof openAnswerSchema>;
export type AttemptAnswer = z.infer<typeof attemptAnswerSchema>;

export const submitAnswerBodySchema = z.object({
  position: z.number().int().nonnegative().max(1_000),
  answer: attemptAnswerSchema.nullable(),
});

export type SubmitAnswerBody = z.infer<typeof submitAnswerBodySchema>;

export const toggleFlagBodySchema = z.object({
  position: z.number().int().nonnegative().max(1_000),
});

export type ToggleFlagBody = z.infer<typeof toggleFlagBodySchema>;

export const attemptItemViewSchema = z.object({
  position: z.number().int().nonnegative(),
  questionId: z.string().min(1),
  topicId: z.string().min(1).nullable(),
  topicName: i18nTextSchema.nullable(),
  type: z.enum(['mcq', 'open']),
  section: z.string().nullable(),
  scenarioText: i18nTextSchema.nullable(),
  text: i18nTextSchema,
  options: z.array(i18nTextSchema).nullable(),
  answer: attemptAnswerSchema.nullable(),
  flagged: z.boolean(),
  isSaved: z.boolean().optional(),
  answeredAt: z.string().nullable(),
  isCorrect: z.boolean().optional(),
  correctIndex: z.number().int().min(0).max(3).nullable().optional(),
  displayAnswer: i18nTextSchema.nullable().optional(),
  explanation: i18nTextSchema.nullable().optional(),
});

export type AttemptItemView = z.infer<typeof attemptItemViewSchema>;

export const topicBreakdownItemSchema = z.object({
  topicId: z.string().nullable(),
  topicName: i18nTextSchema.nullable(),
  correctCount: z.number().int().nonnegative(),
  totalCount: z.number().int().nonnegative(),
  percent: z.number().int().min(0).max(100),
});

export type TopicBreakdownItem = z.infer<typeof topicBreakdownItemSchema>;

export const attemptDuelSchema = z.object({
  slug: z.string().min(1),
});

export type AttemptDuelMeta = z.infer<typeof attemptDuelSchema>;

export const attemptViewSchema = z.object({
  id: z.string().min(1),
  kind: attemptKindSchema,
  mode: z.enum(['practice', 'exam']),
  source: attemptSourceSchema.nullable(),
  retryOf: z.string().nullable(),
  topicId: z.string().nullable(),
  timerMinutes: z.number().int().nonnegative().nullable(),
  status: z.enum(['active', 'finished', 'expired']),
  serverNow: z.string(),
  startedAt: z.string(),
  deadlineAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  questionCount: z.number().int().nonnegative(),
  correctCount: z.number().int().nonnegative(),
  percent: z.number().int().min(0).max(100).nullable(),
  grade: z.enum(ATTEMPT_GRADES).nullable(),
  coinsAwarded: z.number().int().nonnegative(),
  xpAwarded: z.number().int().nonnegative(),
  items: z.array(attemptItemViewSchema),
  topicBreakdown: z.array(topicBreakdownItemSchema).optional(),
  certificateCode: z.string().nullable().optional(),
  duel: attemptDuelSchema.nullable().optional(),
});

export type AttemptView = z.infer<typeof attemptViewSchema>;

export const activeAttemptResponseSchema = z.object({
  attempt: attemptViewSchema.nullable(),
});

export type ActiveAttemptResponse = z.infer<typeof activeAttemptResponseSchema>;

export const practiceAnswerResponseSchema = z.object({
  position: z.number().int().nonnegative(),
  answeredAt: z.string(),
  isCorrect: z.boolean(),
  correctIndex: z.number().int().min(0).max(3).nullable(),
  displayAnswer: i18nTextSchema.nullable(),
  explanation: i18nTextSchema.nullable(),
});

export const examAnswerResponseSchema = z.object({
  saved: z.literal(true),
  position: z.number().int().nonnegative(),
  answeredAt: z.string().nullable(),
});

export const submitAnswerResponseSchema = z.union([
  practiceAnswerResponseSchema,
  examAnswerResponseSchema,
]);

export type PracticeAnswerResponse = z.infer<typeof practiceAnswerResponseSchema>;
export type ExamAnswerResponse = z.infer<typeof examAnswerResponseSchema>;
export type SubmitAnswerResponse = z.infer<typeof submitAnswerResponseSchema>;

export const toggleFlagResponseSchema = z.object({
  position: z.number().int().nonnegative(),
  flagged: z.boolean(),
});

export type ToggleFlagResponse = z.infer<typeof toggleFlagResponseSchema>;
