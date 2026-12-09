import { z } from 'zod';
import {
  DUEL_NAME_MAX_LENGTH,
  DUEL_PAGE_SIZE_DEFAULT,
  DUEL_PAGE_SIZE_MAX,
  DUEL_SLUG_RE,
} from '../../core/config/duels.js';
import { I18N_OPTIONS_COUNT } from '../../core/db/types.js';

export const duelModeSchema = z.enum(['link', 'live']);
export type DuelMode = z.infer<typeof duelModeSchema>;

export function formatDuelDisplayName(rawName: string): string {
  return rawName.trim().slice(0, DUEL_NAME_MAX_LENGTH);
}

export const duelStatusSchema = z.enum([
  'waiting',
  'in_progress',
  'finished',
  'expired',
  'abandoned',
]);
export type DuelStatus = z.infer<typeof duelStatusSchema>;

export const duelResultSchema = z.enum(['win', 'lose', 'draw']);
export type DuelResult = z.infer<typeof duelResultSchema>;

export const duelOptionOrderSchema = z
  .array(
    z
      .number()
      .int()
      .min(0)
      .max(I18N_OPTIONS_COUNT - 1),
  )
  .length(I18N_OPTIONS_COUNT)
  .refine((order) => new Set(order).size === I18N_OPTIONS_COUNT, {
    error: 'Option order must contain distinct indices',
  });

export const duelOptionOrdersSchema = z.array(duelOptionOrderSchema);

export const createDuelBodySchema = z
  .object({
    mode: duelModeSchema,
  })
  .strict();
export type CreateDuelBody = z.infer<typeof createDuelBodySchema>;

export const duelSlugParamsSchema = z
  .object({
    slug: z.string().trim().regex(DUEL_SLUG_RE, { error: 'Invalid duel slug' }),
  })
  .strict();
export type DuelSlugParams = z.infer<typeof duelSlugParamsSchema>;

export const joinDuelBodySchema = z.object({}).strict().optional();
export type JoinDuelBody = z.infer<typeof joinDuelBodySchema>;

export const myDuelsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    size: z.coerce.number().int().min(1).max(DUEL_PAGE_SIZE_MAX).default(DUEL_PAGE_SIZE_DEFAULT),
  })
  .strict();
export type MyDuelsQuery = z.infer<typeof myDuelsQuerySchema>;

export const createDuelResponseSchema = z.object({
  slug: z.string().min(1),
  attemptId: z.uuid().nullable(),
});
export type CreateDuelResponse = z.infer<typeof createDuelResponseSchema>;

export const joinDuelResponseSchema = z.object({
  slug: z.string().min(1),
  attemptId: z.uuid().nullable(),
});
export type JoinDuelResponse = z.infer<typeof joinDuelResponseSchema>;

export const duelSeatViewSchema = z.object({
  seat: z.union([z.literal(1), z.literal(2)]),
  name: z.string().max(DUEL_NAME_MAX_LENGTH),
  finished: z.boolean(),
  correctCount: z.number().int().nonnegative().nullable(),
  durationMs: z.number().int().nonnegative().nullable(),
  result: duelResultSchema.nullable(),
});
export type DuelSeatView = z.infer<typeof duelSeatViewSchema>;

export const duelMeSchema = z.object({
  seat: z.union([z.literal(1), z.literal(2)]),
  attemptId: z.string().nullable(),
});
export type DuelMe = z.infer<typeof duelMeSchema>;

export const duelViewResponseSchema = z.object({
  slug: z.string().min(1),
  mode: duelModeSchema,
  status: duelStatusSchema,
  questionCount: z.number().int().positive(),
  expiresAt: z.string(),
  finishedAt: z.string().nullable(),
  seats: z.array(duelSeatViewSchema),
  me: duelMeSchema.nullable(),
});
export type DuelViewResponse = z.infer<typeof duelViewResponseSchema>;

export const myDuelItemSchema = z.object({
  slug: z.string().min(1),
  mode: duelModeSchema,
  status: duelStatusSchema,
  mySeat: z.union([z.literal(1), z.literal(2)]),
  myAttemptId: z.string().nullable(),
  myCorrectCount: z.number().int().nonnegative().nullable(),
  myDurationMs: z.number().int().nonnegative().nullable(),
  opponentName: z.string().max(DUEL_NAME_MAX_LENGTH).nullable(),
  opponentCorrectCount: z.number().int().nonnegative().nullable(),
  opponentDurationMs: z.number().int().nonnegative().nullable(),
  result: duelResultSchema.nullable(),
  questionCount: z.number().int().positive(),
  createdAt: z.string(),
  expiresAt: z.string(),
  finishedAt: z.string().nullable(),
});
export type MyDuelItem = z.infer<typeof myDuelItemSchema>;

export const myDuelsResponseSchema = z.object({
  items: z.array(myDuelItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1),
  size: z.number().int().min(1).max(DUEL_PAGE_SIZE_MAX),
});
export type MyDuelsResponse = z.infer<typeof myDuelsResponseSchema>;
