import { z } from 'zod';
import { ADMIN_ID_MAX, ADMIN_REORDER_MAX_IDS, ADMIN_URL_MAX } from '../config/admin-content.js';

function localized(max: number) {
  return z.string().trim().min(1).max(max);
}

export function boundedI18n(max: number) {
  return z
    .object({
      uz: localized(max),
      ru: localized(max).optional(),
      en: localized(max).optional(),
    })
    .strict();
}

export function boundedText(max: number) {
  return localized(max);
}

export const httpsUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(ADMIN_URL_MAX)
  .refine(
    (value) => {
      try {
        const url = new URL(value);
        return (
          url.protocol === 'https:' &&
          url.hostname.length > 0 &&
          url.username === '' &&
          url.password === ''
        );
      } catch {
        return false;
      }
    },
    { error: 'URL must be https' },
  );

export const uuidIdParamsSchema = z.object({ id: z.uuid() }).strict();

export const reorderBodySchema = z
  .object({
    ids: z.array(z.string().min(1).max(ADMIN_ID_MAX)).min(1).max(ADMIN_REORDER_MAX_IDS),
  })
  .strict()
  .refine((body) => new Set(body.ids).size === body.ids.length, {
    error: 'ids must be unique',
    path: ['ids'],
  });
export type ReorderBody = z.infer<typeof reorderBodySchema>;

export function nonEmptyPatch<T extends z.ZodType<Record<string, unknown>>>(schema: T) {
  return schema.refine((value) => Object.keys(value).length > 0, {
    error: 'At least one field is required',
  });
}
