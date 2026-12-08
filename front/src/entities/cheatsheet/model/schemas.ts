import { z } from 'zod';
import { I18nTextSchema } from '@/shared/lib';

export const CheatsheetItemSchema = z.object({
  id: z.string().min(1),
  position: z.number().int().nonnegative(),
  topic: I18nTextSchema,
  metric: I18nTextSchema,
  rule: I18nTextSchema,
});

export type CheatsheetItem = z.infer<typeof CheatsheetItemSchema>;

export const CheatsheetResponseSchema = z.object({
  items: z.array(CheatsheetItemSchema),
});

export type CheatsheetResponse = z.infer<typeof CheatsheetResponseSchema>;
