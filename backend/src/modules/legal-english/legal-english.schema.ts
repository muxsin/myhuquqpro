import { z } from 'zod';
import { CONTENT_LIST_SIZE_MAX } from '../../core/config/constants.js';
import { i18nTextSchema } from '../../core/db/types.js';

export const listLegalEnglishQuerySchema = z
  .object({
    size: z.coerce.number().int().min(1).max(CONTENT_LIST_SIZE_MAX).optional(),
  })
  .strict();
export type ListLegalEnglishQuery = z.infer<typeof listLegalEnglishQuerySchema>;

export const legalTermSchema = z.object({
  id: z.string().min(1),
  en: z.string().min(1),
  translation: i18nTextSchema,
  category: z.string().min(1),
  example: z.string().nullable(),
  position: z.number().int().nonnegative(),
});
export type LegalTermDto = z.infer<typeof legalTermSchema>;

export const collocationSchema = z.object({
  id: z.string().min(1),
  position: z.number().int().nonnegative(),
  phrase: z.string().min(1),
  meaning: i18nTextSchema,
});
export type CollocationDto = z.infer<typeof collocationSchema>;

export const legalEnglishResponseSchema = z.object({
  terms: z.array(legalTermSchema),
  collocations: z.array(collocationSchema),
});
export type LegalEnglishResponse = z.infer<typeof legalEnglishResponseSchema>;
