import { z } from 'zod';
import { CONTENT_LIST_SIZE_MAX } from '../../core/config/constants.js';
import { i18nTextSchema } from '../../core/db/types.js';

export const listCheatsheetQuerySchema = z
  .object({
    size: z.coerce.number().int().min(1).max(CONTENT_LIST_SIZE_MAX).optional(),
  })
  .strict();
export type ListCheatsheetQuery = z.infer<typeof listCheatsheetQuerySchema>;

export const cheatsheetItemSchema = z.object({
  id: z.string().min(1),
  position: z.number().int().nonnegative(),
  topic: i18nTextSchema,
  metric: i18nTextSchema,
  rule: i18nTextSchema,
});
export type CheatsheetItemDto = z.infer<typeof cheatsheetItemSchema>;

export const cheatsheetResponseSchema = z.object({
  items: z.array(cheatsheetItemSchema),
});
export type CheatsheetResponse = z.infer<typeof cheatsheetResponseSchema>;
