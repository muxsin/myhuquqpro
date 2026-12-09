import { z } from 'zod';
import { DUEL_NAME_MAX_LENGTH } from '@/shared/config';

export const DuelModeSchema = z.enum(['link', 'live']);
export type DuelMode = z.infer<typeof DuelModeSchema>;

export const DuelStatusSchema = z.enum([
  'waiting',
  'in_progress',
  'finished',
  'expired',
  'abandoned',
]);
export type DuelStatus = z.infer<typeof DuelStatusSchema>;

export const DuelResultSchema = z.enum(['win', 'lose', 'draw']);
export type DuelResult = z.infer<typeof DuelResultSchema>;

export const CreateDuelBodySchema = z.object({
  mode: DuelModeSchema,
});
export type CreateDuelBody = z.infer<typeof CreateDuelBodySchema>;

export const CreateDuelResponseSchema = z.object({
  slug: z.string().min(1),
  attemptId: z.string().uuid().nullable(),
});
export type CreateDuelResponse = z.infer<typeof CreateDuelResponseSchema>;

export const JoinDuelResponseSchema = z.object({
  slug: z.string().min(1),
  attemptId: z.string().uuid().nullable(),
});
export type JoinDuelResponse = z.infer<typeof JoinDuelResponseSchema>;

export const DuelSeatViewSchema = z.object({
  seat: z.union([z.literal(1), z.literal(2)]),
  name: z.string().max(DUEL_NAME_MAX_LENGTH),
  finished: z.boolean(),
  correctCount: z.number().int().nonnegative().nullable(),
  durationMs: z.number().int().nonnegative().nullable(),
  result: DuelResultSchema.nullable(),
});
export type DuelSeatView = z.infer<typeof DuelSeatViewSchema>;

export const DuelMeSchema = z.object({
  seat: z.union([z.literal(1), z.literal(2)]),
  attemptId: z.string().nullable(),
});
export type DuelMe = z.infer<typeof DuelMeSchema>;

export const DuelViewResponseSchema = z.object({
  slug: z.string().min(1),
  mode: DuelModeSchema,
  status: DuelStatusSchema,
  questionCount: z.number().int().positive(),
  expiresAt: z.string(),
  finishedAt: z.string().nullable(),
  seats: z.array(DuelSeatViewSchema),
  me: DuelMeSchema.nullable(),
});
export type DuelViewResponse = z.infer<typeof DuelViewResponseSchema>;

export const MyDuelItemSchema = z.object({
  slug: z.string().min(1),
  mode: DuelModeSchema,
  status: DuelStatusSchema,
  mySeat: z.union([z.literal(1), z.literal(2)]),
  myAttemptId: z.string().nullable(),
  myCorrectCount: z.number().int().nonnegative().nullable(),
  myDurationMs: z.number().int().nonnegative().nullable(),
  opponentName: z.string().max(DUEL_NAME_MAX_LENGTH).nullable(),
  opponentCorrectCount: z.number().int().nonnegative().nullable(),
  opponentDurationMs: z.number().int().nonnegative().nullable(),
  result: DuelResultSchema.nullable(),
  questionCount: z.number().int().positive(),
  createdAt: z.string(),
  expiresAt: z.string(),
  finishedAt: z.string().nullable(),
});
export type MyDuelItem = z.infer<typeof MyDuelItemSchema>;

export const MyDuelsResponseSchema = z.object({
  items: z.array(MyDuelItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1),
  size: z.number().int().min(1),
});
export type MyDuelsResponse = z.infer<typeof MyDuelsResponseSchema>;
