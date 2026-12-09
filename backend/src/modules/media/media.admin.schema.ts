import { z } from 'zod';
import { ADMIN_SHORT_TEXT_MAX } from '../../core/config/admin-content.js';
import { boundedI18n, nonEmptyPatch } from '../../core/admin/content-schema.js';
import { parseYoutubeId } from './youtube.js';

const youtubeUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(ADMIN_SHORT_TEXT_MAX)
  .transform((value, ctx) => {
    const id = parseYoutubeId(value);
    if (id === null) {
      ctx.addIssue({ code: 'custom', message: 'Invalid YouTube URL' });
      return z.NEVER;
    }
    return id;
  });

const topicIdSchema = z.string().regex(/^[a-z0-9_]{1,64}$/);

const createShape = {
  title: boundedI18n(ADMIN_SHORT_TEXT_MAX),
  topicId: topicIdSchema.nullable().default(null),
  url: youtubeUrlSchema,
};

export const createVideoBodySchema = z
  .object(createShape)
  .strict()
  .transform(({ url, ...rest }) => ({ ...rest, youtubeId: url }));
export type CreateVideoInput = z.output<typeof createVideoBodySchema>;

export const updateVideoBodySchema = nonEmptyPatch(
  z
    .object({
      title: createShape.title.optional(),
      topicId: topicIdSchema.nullable().optional(),
      url: youtubeUrlSchema.optional(),
    })
    .strict()
    .transform(({ url, ...rest }) => (url === undefined ? rest : { ...rest, youtubeId: url })),
);
export type UpdateVideoInput = z.output<typeof updateVideoBodySchema>;
