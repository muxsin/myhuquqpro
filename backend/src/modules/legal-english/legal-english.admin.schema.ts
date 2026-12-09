import { z } from 'zod';
import { boundedI18n, boundedText, nonEmptyPatch } from '../../core/admin/content-schema.js';
import { ADMIN_ID_MAX, ADMIN_SHORT_TEXT_MAX } from '../../core/config/admin-content.js';

export function slugifyTerm(input: string): string {
  return input
    .toLowerCase()
    .replace(/['ʻʼ‘’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, ADMIN_ID_MAX);
}

export const termIdParamsSchema = z
  .object({
    id: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(ADMIN_ID_MAX),
  })
  .strict();

const termShape = {
  en: boundedText(ADMIN_SHORT_TEXT_MAX),
  translation: boundedI18n(ADMIN_SHORT_TEXT_MAX),
  category: boundedText(ADMIN_SHORT_TEXT_MAX),
  example: boundedText(ADMIN_SHORT_TEXT_MAX).nullable().default(null),
};

export const createTermBodySchema = z
  .object(termShape)
  .strict()
  .refine((body) => slugifyTerm(body.en).length > 0, {
    error: 'Term must contain latin letters or digits',
    path: ['en'],
  });
export type CreateTermInput = z.output<typeof createTermBodySchema>;

export const updateTermBodySchema = nonEmptyPatch(
  z
    .object({
      en: termShape.en.optional(),
      translation: termShape.translation.optional(),
      category: termShape.category.optional(),
      example: boundedText(ADMIN_SHORT_TEXT_MAX).nullable().optional(),
    })
    .strict(),
);
export type UpdateTermInput = z.output<typeof updateTermBodySchema>;

const collocationShape = {
  phrase: boundedText(ADMIN_SHORT_TEXT_MAX),
  meaning: boundedI18n(ADMIN_SHORT_TEXT_MAX),
};

export const createCollocationBodySchema = z.object(collocationShape).strict();
export type CreateCollocationInput = z.output<typeof createCollocationBodySchema>;

export const updateCollocationBodySchema = nonEmptyPatch(
  z.object(collocationShape).partial().strict(),
);
export type UpdateCollocationInput = z.output<typeof updateCollocationBodySchema>;
