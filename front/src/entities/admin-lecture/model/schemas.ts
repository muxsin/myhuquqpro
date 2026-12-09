import { z } from 'zod';
import { I18nTextSchema } from '@/shared/lib';

export const ADMIN_LECTURE_HEADING_MAX = 300;
export const ADMIN_LECTURE_BODY_MAX = 100_000;
export const ADMIN_LECTURE_PAGE_SIZE = 50;

export const AdminLectureListItemSchema = z.object({
  id: z.string().min(1),
  topicId: z.string(),
  position: z.number().int(),
  heading: I18nTextSchema,
});
export type AdminLectureListItem = z.infer<typeof AdminLectureListItemSchema>;

export const AdminLectureSchema = AdminLectureListItemSchema.extend({ body: I18nTextSchema });
export type AdminLecture = z.infer<typeof AdminLectureSchema>;

export const AdminLectureListResponseSchema = z.object({
  items: z.array(AdminLectureListItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1),
  size: z.number().int().min(1),
});
export type AdminLectureListResponse = z.infer<typeof AdminLectureListResponseSchema>;

export const AdminLectureResponseSchema = z.object({ lecture: AdminLectureSchema });

export const AdminLectureReorderResponseSchema = z.object({
  items: z.array(AdminLectureListItemSchema),
});

export const AdminLectureDeleteResponseSchema = z.object({ ok: z.literal(true) });

type LocalizedInput = { uz: string; ru?: string; en?: string };

export type AdminLectureInput = { heading: LocalizedInput; body: LocalizedInput };
export type AdminLectureCreateInput = AdminLectureInput & { topicId: string };
