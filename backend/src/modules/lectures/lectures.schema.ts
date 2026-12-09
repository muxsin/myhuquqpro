import { z } from 'zod';
import {
  LECTURE_BODY_MAX,
  LECTURE_HEADING_MAX,
  LECTURE_PAGE_SIZE_DEFAULT,
  LECTURE_PAGE_SIZE_MAX,
  LECTURE_REORDER_MAX,
  TOPIC_ID_RE,
} from '../../core/config/questions.js';

const trimmed = (max: number) => z.string().trim().min(1).max(max);
const i18n = (max: number) =>
  z.strictObject({ uz: trimmed(max), ru: trimmed(max).optional(), en: trimmed(max).optional() });

const topicIdSchema = z.string().regex(TOPIC_ID_RE);
const headingSchema = i18n(LECTURE_HEADING_MAX);
const bodySchema = i18n(LECTURE_BODY_MAX);

export const lectureIdParamsSchema = z.strictObject({ id: z.uuid() });
export type LectureIdParams = z.infer<typeof lectureIdParamsSchema>;

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export const adminListLecturesQuerySchema = z.strictObject({
  topic: z.preprocess(emptyToUndefined, topicIdSchema.optional()),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  size: z.coerce
    .number()
    .int()
    .min(1)
    .max(LECTURE_PAGE_SIZE_MAX)
    .default(LECTURE_PAGE_SIZE_DEFAULT),
});
export type AdminListLecturesQuery = z.output<typeof adminListLecturesQuerySchema>;

export const createLectureBodySchema = z.strictObject({
  topicId: topicIdSchema,
  heading: headingSchema,
  body: bodySchema,
});
export type CreateLectureBody = z.output<typeof createLectureBodySchema>;

export const updateLectureBodySchema = z
  .strictObject({ heading: headingSchema, body: bodySchema })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { error: 'At least one field is required' });
export type UpdateLectureBody = z.output<typeof updateLectureBodySchema>;

export const reorderLecturesBodySchema = z.strictObject({
  topicId: topicIdSchema,
  ids: z.array(z.uuid()).min(1).max(LECTURE_REORDER_MAX),
});
export type ReorderLecturesBody = z.output<typeof reorderLecturesBodySchema>;

export const adminLectureListItemSchema = z.object({
  id: z.uuid(),
  topicId: z.string(),
  position: z.number().int(),
  heading: headingSchema,
});

export const adminLectureSchema = adminLectureListItemSchema.extend({ body: bodySchema });
export type AdminLectureDto = z.infer<typeof adminLectureSchema>;

export const adminLectureListResponseSchema = z.object({
  items: z.array(adminLectureListItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1),
  size: z.number().int().min(1).max(LECTURE_PAGE_SIZE_MAX),
});
export type AdminLectureListResponse = z.infer<typeof adminLectureListResponseSchema>;

export const adminLectureResponseSchema = z.object({ lecture: adminLectureSchema });
export type AdminLectureResponse = z.infer<typeof adminLectureResponseSchema>;

export const adminReorderLecturesResponseSchema = z.object({
  items: z.array(adminLectureListItemSchema),
});
export type AdminReorderLecturesResponse = z.infer<typeof adminReorderLecturesResponseSchema>;

export const adminDeleteLectureResponseSchema = z.object({ ok: z.literal(true) });
export type AdminDeleteLectureResponse = z.infer<typeof adminDeleteLectureResponseSchema>;
