import { z } from 'zod';
import { I18nTextSchema } from '@/shared/lib';

export const LawItemSchema = z.object({
  id: z.string().min(1),
  position: z.number().int().nonnegative(),
  number: z.string().min(1),
  title: I18nTextSchema,
  url: z.string().min(1),
});

export type LawItem = z.infer<typeof LawItemSchema>;

export const LawsResponseSchema = z.object({
  items: z.array(LawItemSchema),
});

export type LawsResponse = z.infer<typeof LawsResponseSchema>;

export const ConsultingCaseSchema = z.object({
  id: z.string().min(1),
  position: z.number().int().nonnegative(),
  badge: I18nTextSchema,
  title: I18nTextSchema,
  solution: I18nTextSchema,
});

export type ConsultingCase = z.infer<typeof ConsultingCaseSchema>;

export const ConsultingResponseSchema = z.object({
  cases: z.array(ConsultingCaseSchema),
});

export type ConsultingResponse = z.infer<typeof ConsultingResponseSchema>;
