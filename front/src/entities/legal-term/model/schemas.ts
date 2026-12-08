import { z } from 'zod';
import { I18nTextSchema } from '@/shared/lib';

export const LegalTermSchema = z.object({
  id: z.string().min(1),
  en: z.string().min(1),
  translation: I18nTextSchema,
  category: z.string().min(1),
  example: z.string().nullable(),
  position: z.number().int().nonnegative(),
});

export type LegalTerm = z.infer<typeof LegalTermSchema>;

export const CollocationSchema = z.object({
  id: z.string().min(1),
  position: z.number().int().nonnegative(),
  phrase: z.string().min(1),
  meaning: I18nTextSchema,
});

export type Collocation = z.infer<typeof CollocationSchema>;

export const LegalEnglishResponseSchema = z.object({
  terms: z.array(LegalTermSchema),
  collocations: z.array(CollocationSchema),
});

export type LegalEnglishResponse = z.infer<typeof LegalEnglishResponseSchema>;
