import { z } from 'zod';
import {
  TOPIC_DESCRIPTION_MAX,
  TOPIC_ICON_MAX,
  TOPIC_ICON_RE,
  TOPIC_ID_RE,
  TOPIC_NAME_MAX,
  TOPIC_SORT_MAX,
} from '../../core/config/questions.js';

const trimmed = (max: number) => z.string().trim().min(1).max(max);
const i18n = (max: number) =>
  z.strictObject({ uz: trimmed(max), ru: trimmed(max).optional(), en: trimmed(max).optional() });

const topicIdSchema = z.string().regex(TOPIC_ID_RE);
const iconSchema = z.string().max(TOPIC_ICON_MAX).regex(TOPIC_ICON_RE);
const sortSchema = z.number().int().min(1).max(TOPIC_SORT_MAX);
const nameSchema = i18n(TOPIC_NAME_MAX);
const descriptionSchema = i18n(TOPIC_DESCRIPTION_MAX);

export const topicIdParamsSchema = z.strictObject({ id: topicIdSchema });
export type TopicIdParams = z.infer<typeof topicIdParamsSchema>;

export const createTopicBodySchema = z.strictObject({
  id: topicIdSchema,
  sort: sortSchema,
  icon: iconSchema,
  name: nameSchema,
  description: descriptionSchema,
});
export type CreateTopicBody = z.output<typeof createTopicBodySchema>;

export const updateTopicBodySchema = z
  .strictObject({
    sort: sortSchema,
    icon: iconSchema,
    name: nameSchema,
    description: descriptionSchema,
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { error: 'At least one field is required' });
export type UpdateTopicBody = z.output<typeof updateTopicBodySchema>;

export const adminTopicSchema = z.object({
  id: z.string(),
  sort: z.number().int(),
  icon: z.string(),
  name: nameSchema,
  description: descriptionSchema,
  questionCount: z.number().int().nonnegative(),
  lectureCount: z.number().int().nonnegative(),
});
export type AdminTopicDto = z.infer<typeof adminTopicSchema>;

export const adminTopicListResponseSchema = z.object({ items: z.array(adminTopicSchema) });
export type AdminTopicListResponse = z.infer<typeof adminTopicListResponseSchema>;

export const adminTopicResponseSchema = z.object({ topic: adminTopicSchema });
export type AdminTopicResponse = z.infer<typeof adminTopicResponseSchema>;

export const adminDeleteTopicResponseSchema = z.object({ ok: z.literal(true) });
export type AdminDeleteTopicResponse = z.infer<typeof adminDeleteTopicResponseSchema>;
