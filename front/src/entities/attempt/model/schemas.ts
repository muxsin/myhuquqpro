import { z } from 'zod';
import { RankInfoSchema } from '@/shared/config';
import { I18nTextSchema } from '@/shared/lib';

export const ATTEMPT_GRADES = ['A+', 'A', 'B+', 'B', 'C+', 'C', 'not_ready'] as const;
export type AttemptGrade = (typeof ATTEMPT_GRADES)[number];

export const TIMER_CHOICES = [0, 15, 30, 45, 90] as const;
export type TimerChoice = (typeof TIMER_CHOICES)[number];

export const AttemptKindSchema = z.enum([
  'demo',
  'practice',
  'exam',
  'notebook',
  'course_s2',
  'course_s3',
  'duel',
  'legal_en',
]);
export type AttemptKind = z.infer<typeof AttemptKindSchema>;

export const AttemptSourceSchema = z.enum(['wrong', 'saved']);
export type AttemptSource = z.infer<typeof AttemptSourceSchema>;

export const AttemptTimerMinutesSchema = z
  .number()
  .int()
  .refine((value): value is TimerChoice => (TIMER_CHOICES as readonly number[]).includes(value), {
    error: 'Invalid timerMinutes choice',
  });

export const CreateAttemptBodySchema = z.object({
  kind: AttemptKindSchema,
  topicId: z.string().trim().min(1).max(64).optional(),
  timerMinutes: AttemptTimerMinutesSchema.optional(),
  source: AttemptSourceSchema.optional(),
  retryOf: z.string().uuid().optional(),
});
export type CreateAttemptBody = z.infer<typeof CreateAttemptBodySchema>;

export const McqAnswerSchema = z.object({
  selectedIndex: z.number().int().min(0).max(3),
});
export type McqAnswer = z.infer<typeof McqAnswerSchema>;

export const OpenAnswerSchema = z.object({
  text: z.string().trim().min(1).max(1_000),
});
export type OpenAnswer = z.infer<typeof OpenAnswerSchema>;

export const AttemptAnswerSchema = z.union([McqAnswerSchema, OpenAnswerSchema]);
export type AttemptAnswer = z.infer<typeof AttemptAnswerSchema>;

export const SubmitAnswerBodySchema = z.object({
  position: z.number().int().nonnegative().max(1_000),
  answer: AttemptAnswerSchema.nullable(),
});
export type SubmitAnswerBody = z.infer<typeof SubmitAnswerBodySchema>;

export const ToggleFlagBodySchema = z.object({
  position: z.number().int().nonnegative().max(1_000),
});
export type ToggleFlagBody = z.infer<typeof ToggleFlagBodySchema>;

export const AttemptItemViewSchema = z.object({
  position: z.number().int().nonnegative(),
  questionId: z.string().min(1),
  topicId: z.string().min(1).nullable(),
  topicName: I18nTextSchema.nullable(),
  type: z.enum(['mcq', 'open']),
  section: z.string().nullable(),
  scenarioText: I18nTextSchema.nullable(),
  text: I18nTextSchema,
  options: z.array(I18nTextSchema).nullable(),
  answer: AttemptAnswerSchema.nullable(),
  flagged: z.boolean(),
  isSaved: z.boolean().optional(),
  answeredAt: z.string().nullable(),
  isCorrect: z.boolean().optional(),
  correctIndex: z.number().int().min(0).max(3).nullable().optional(),
  displayAnswer: I18nTextSchema.nullable().optional(),
  explanation: I18nTextSchema.nullable().optional(),
});
export type AttemptItemView = z.infer<typeof AttemptItemViewSchema>;

export const TopicBreakdownItemSchema = z.object({
  topicId: z.string().nullable(),
  topicName: I18nTextSchema.nullable(),
  correctCount: z.number().int().nonnegative(),
  totalCount: z.number().int().nonnegative(),
  percent: z.number().int().min(0).max(100),
});
export type TopicBreakdownItem = z.infer<typeof TopicBreakdownItemSchema>;

export const AttemptDuelMetaSchema = z.object({
  slug: z.string().min(1),
});
export type AttemptDuelMeta = z.infer<typeof AttemptDuelMetaSchema>;

export const AttemptViewSchema = z.object({
  id: z.string().min(1),
  kind: AttemptKindSchema,
  mode: z.enum(['practice', 'exam']),
  source: AttemptSourceSchema.nullable(),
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
  items: z.array(AttemptItemViewSchema),
  topicBreakdown: z.array(TopicBreakdownItemSchema).optional(),
  certificateCode: z.string().nullable().optional(),
  duel: AttemptDuelMetaSchema.nullable().optional(),
});
export type AttemptView = z.infer<typeof AttemptViewSchema>;

export const ActiveAttemptResponseSchema = z.object({
  attempt: AttemptViewSchema.nullable(),
});
export type ActiveAttemptResponse = z.infer<typeof ActiveAttemptResponseSchema>;

export const PracticeAnswerResponseSchema = z.object({
  position: z.number().int().nonnegative(),
  answeredAt: z.string(),
  isCorrect: z.boolean(),
  correctIndex: z.number().int().min(0).max(3).nullable(),
  displayAnswer: I18nTextSchema.nullable(),
  explanation: I18nTextSchema.nullable(),
});
export type PracticeAnswerResponse = z.infer<typeof PracticeAnswerResponseSchema>;

export const ExamAnswerResponseSchema = z.object({
  saved: z.literal(true),
  position: z.number().int().nonnegative(),
  answeredAt: z.string().nullable(),
});
export type ExamAnswerResponse = z.infer<typeof ExamAnswerResponseSchema>;

export const SubmitAnswerResponseSchema = z.union([
  PracticeAnswerResponseSchema,
  ExamAnswerResponseSchema,
]);
export type SubmitAnswerResponse = z.infer<typeof SubmitAnswerResponseSchema>;

export const ToggleFlagResponseSchema = z.object({
  position: z.number().int().nonnegative(),
  flagged: z.boolean(),
});
export type ToggleFlagResponse = z.infer<typeof ToggleFlagResponseSchema>;

export const NotebookTabSchema = z.enum(['wrong', 'saved']);
export type NotebookTab = z.infer<typeof NotebookTabSchema>;

export const NotebookItemSchema = z.object({
  questionId: z.string().min(1),
  topicId: z.string().min(1).nullable(),
  topicName: I18nTextSchema.nullable(),
  type: z.enum(['mcq', 'open']),
  text: I18nTextSchema,
  options: z.array(I18nTextSchema).nullable(),
  correctIndex: z.number().int().min(0).max(3).nullable(),
  displayAnswer: I18nTextSchema.nullable(),
  explanation: I18nTextSchema.nullable(),
  wrongAt: z.string().nullable(),
  savedAt: z.string().nullable(),
});
export type NotebookItem = z.infer<typeof NotebookItemSchema>;

export const NotebookResponseSchema = z.object({
  items: z.array(NotebookItemSchema),
  counts: z.object({
    wrong: z.number().int().nonnegative(),
    saved: z.number().int().nonnegative(),
  }),
  page: z.number().int().min(1).optional(),
  size: z.number().int().min(1).optional(),
});
export type NotebookResponse = z.infer<typeof NotebookResponseSchema>;

export const NotebookSavedResponseSchema = z.object({
  saved: z.boolean(),
});
export type NotebookSavedResponse = z.infer<typeof NotebookSavedResponseSchema>;

export const NotebookRemoveWrongResponseSchema = z.object({
  ok: z.literal(true),
});
export type NotebookRemoveWrongResponse = z.infer<typeof NotebookRemoveWrongResponseSchema>;

export const NotebookClearResponseSchema = z.object({
  cleared: z.number().int().nonnegative(),
});
export type NotebookClearResponse = z.infer<typeof NotebookClearResponseSchema>;

export const ResultItemSchema = z.object({
  id: z.string().min(1),
  kind: AttemptKindSchema,
  topicId: z.string().min(1).nullable(),
  topicName: I18nTextSchema.nullable(),
  questionCount: z.number().int().nonnegative(),
  correctCount: z.number().int().nonnegative(),
  percent: z.number().int().min(0).max(100).nullable(),
  grade: z.enum(ATTEMPT_GRADES).nullable(),
  coinsAwarded: z.number().int().nonnegative(),
  xpAwarded: z.number().int().nonnegative(),
  startedAt: z.string(),
  finishedAt: z.string(),
});
export type ResultItem = z.infer<typeof ResultItemSchema>;

export const ResultsResponseSchema = z.object({
  items: z.array(ResultItemSchema),
  nextCursor: z.string().nullable(),
});
export type ResultsResponse = z.infer<typeof ResultsResponseSchema>;

export const LeaderboardEntrySchema = z.object({
  position: z.number().int().positive(),
  userId: z.string().min(1),
  name: z.string().min(1),
  xp: z.number().int().nonnegative(),
  rank: RankInfoSchema,
  attemptsCount: z.number().int().nonnegative(),
  bestPercent: z.number().int().nullable(),
});
export type LeaderboardEntry = z.infer<typeof LeaderboardEntrySchema>;

export const LeaderboardTopListSchema = z.array(LeaderboardEntrySchema);

export const LeaderboardResponseSchema = z.object({
  items: LeaderboardTopListSchema,
  myPlace: LeaderboardEntrySchema.nullable(),
});
export type LeaderboardResponse = z.infer<typeof LeaderboardResponseSchema>;
