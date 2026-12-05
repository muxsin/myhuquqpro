import { z } from 'zod';
import { NOTEBOOK_PAGE_SIZE_DEFAULT, NOTEBOOK_PAGE_SIZE_MAX } from '../../core/config/constants.js';
import { i18nTextSchema } from '../../core/db/types.js';

export const notebookTabSchema = z.enum(['wrong', 'saved']);
export type NotebookTab = z.infer<typeof notebookTabSchema>;

export const notebookGetQuerySchema = z.object({
  tab: notebookTabSchema.default('wrong'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  size: z.coerce
    .number()
    .int()
    .min(1)
    .max(NOTEBOOK_PAGE_SIZE_MAX)
    .default(NOTEBOOK_PAGE_SIZE_DEFAULT),
});
export type NotebookGetQuery = z.infer<typeof notebookGetQuerySchema>;

export const notebookDeleteQuerySchema = z.object({
  tab: notebookTabSchema,
});
export type NotebookDeleteQuery = z.infer<typeof notebookDeleteQuerySchema>;

export const notebookQuestionParamsSchema = z.object({
  questionId: z.string().trim().min(1).max(128),
});
export type NotebookQuestionParams = z.infer<typeof notebookQuestionParamsSchema>;

export const notebookItemSchema = z.object({
  questionId: z.string().min(1),
  topicId: z.string().min(1).nullable(),
  topicName: i18nTextSchema.nullable(),
  type: z.enum(['mcq', 'open']),
  text: i18nTextSchema,
  options: z.array(i18nTextSchema).nullable(),
  correctIndex: z.number().int().min(0).max(3).nullable(),
  displayAnswer: i18nTextSchema.nullable(),
  explanation: i18nTextSchema.nullable(),
  wrongAt: z.string().nullable(),
  savedAt: z.string().nullable(),
});
export type NotebookItem = z.infer<typeof notebookItemSchema>;

export const notebookResponseSchema = z.object({
  items: z.array(notebookItemSchema),
  counts: z.object({
    wrong: z.number().int().nonnegative(),
    saved: z.number().int().nonnegative(),
  }),
  page: z.number().int().min(1),
  size: z.number().int().min(1).max(NOTEBOOK_PAGE_SIZE_MAX),
});
export type NotebookResponse = z.infer<typeof notebookResponseSchema>;

export const notebookSavedResponseSchema = z.object({
  saved: z.boolean(),
});
export type NotebookSavedResponse = z.infer<typeof notebookSavedResponseSchema>;

export const notebookRemoveWrongResponseSchema = z.object({
  ok: z.literal(true),
});
export type NotebookRemoveWrongResponse = z.infer<typeof notebookRemoveWrongResponseSchema>;

export const notebookClearResponseSchema = z.object({
  cleared: z.number().int().nonnegative(),
});
export type NotebookClearResponse = z.infer<typeof notebookClearResponseSchema>;
