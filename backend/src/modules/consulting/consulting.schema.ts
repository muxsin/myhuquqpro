import { z } from 'zod';
import { CONTENT_LIST_SIZE_MAX } from '../../core/config/constants.js';
import { i18nTextSchema } from '../../core/db/types.js';

export const listConsultingQuerySchema = z
  .object({
    size: z.coerce.number().int().min(1).max(CONTENT_LIST_SIZE_MAX).optional(),
  })
  .strict();
export type ListConsultingQuery = z.infer<typeof listConsultingQuerySchema>;

export const consultingCaseSchema = z.object({
  id: z.string().min(1),
  position: z.number().int().nonnegative(),
  badge: i18nTextSchema,
  title: i18nTextSchema,
  solution: i18nTextSchema,
});
export type ConsultingCaseDto = z.infer<typeof consultingCaseSchema>;

export const consultingResponseSchema = z.object({
  cases: z.array(consultingCaseSchema),
});
export type ConsultingResponse = z.infer<typeof consultingResponseSchema>;

export const lawItemSchema = z.object({
  id: z.string().min(1),
  position: z.number().int().nonnegative(),
  number: z.string().min(1),
  title: i18nTextSchema,
  url: z.string().min(1),
});
export type LawItemDto = z.infer<typeof lawItemSchema>;

export const lawsResponseSchema = z.object({
  items: z.array(lawItemSchema),
});
export type LawsResponse = z.infer<typeof lawsResponseSchema>;
