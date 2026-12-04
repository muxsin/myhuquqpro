import { z } from 'zod';
import { ATTEMPT_GRADES } from '../../core/attempts/policy.js';
import { i18nTextSchema } from '../../core/db/types.js';
import { attemptKindSchema } from './attempts.schema.js';

export const resultsQuerySchema = z.object({
  cursor: z.string().trim().min(1).max(256).optional(),
});
export type ResultsQuery = z.infer<typeof resultsQuerySchema>;

export const resultsCursorPayloadSchema = z.object({
  finishedAt: z.iso.datetime(),
  id: z.uuid(),
});
export type ResultsCursorPayload = z.infer<typeof resultsCursorPayloadSchema>;

export const resultItemSchema = z.object({
  id: z.string().min(1),
  kind: attemptKindSchema,
  topicId: z.string().min(1).nullable(),
  topicName: i18nTextSchema.nullable(),
  questionCount: z.number().int().nonnegative(),
  correctCount: z.number().int().nonnegative(),
  percent: z.number().int().min(0).max(100).nullable(),
  grade: z.enum(ATTEMPT_GRADES).nullable(),
  coinsAwarded: z.number().int().nonnegative(),
  xpAwarded: z.number().int().nonnegative(),
  startedAt: z.string(),
  finishedAt: z.string(),
});
export type ResultItem = z.infer<typeof resultItemSchema>;

export const resultsResponseSchema = z.object({
  items: z.array(resultItemSchema),
  nextCursor: z.string().nullable(),
});
export type ResultsResponse = z.infer<typeof resultsResponseSchema>;
