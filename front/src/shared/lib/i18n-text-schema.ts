import { z } from 'zod';

const localizedStringSchema = z.string().trim().min(1);

export const I18nTextSchema = z.object({
  uz: localizedStringSchema,
  ru: localizedStringSchema.optional(),
  en: localizedStringSchema.optional(),
});

export type I18nText = z.infer<typeof I18nTextSchema>;
