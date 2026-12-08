import { z } from 'zod';
import { CONTENT_LIST_SIZE_MAX, YOUTUBE_ID_RE } from '../../core/config/constants.js';
import { i18nTextSchema } from '../../core/db/types.js';

export const listVideosQuerySchema = z
  .object({
    topic: z
      .string()
      .regex(/^[a-z0-9_]{1,64}$/)
      .optional(),
    size: z.coerce.number().int().min(1).max(CONTENT_LIST_SIZE_MAX).optional(),
  })
  .strict();
export type ListVideosQuery = z.infer<typeof listVideosQuerySchema>;

export const listLecturesQuerySchema = z
  .object({
    size: z.coerce.number().int().min(1).max(CONTENT_LIST_SIZE_MAX).optional(),
  })
  .strict();
export type ListLecturesQuery = z.infer<typeof listLecturesQuerySchema>;

export const videoItemSchema = z.object({
  id: z.string().min(1),
  title: i18nTextSchema,
  topicId: z.string().min(1).nullable(),
  topicName: i18nTextSchema.nullable(),
  youtubeId: z.string().regex(YOUTUBE_ID_RE),
  position: z.number().int().nonnegative(),
  createdAt: z.string(),
});
export type VideoItemDto = z.infer<typeof videoItemSchema>;

export const videosResponseSchema = z.object({
  items: z.array(videoItemSchema),
});
export type VideosResponse = z.infer<typeof videosResponseSchema>;

export const lectureParagraphSchema = z.object({
  position: z.number().int().nonnegative(),
  heading: i18nTextSchema,
  body: i18nTextSchema,
});
export type LectureParagraphDto = z.infer<typeof lectureParagraphSchema>;

export const lectureGroupSchema = z.object({
  topicId: z.string().min(1),
  topicName: i18nTextSchema,
  sort: z.number().int().nonnegative(),
  paragraphs: z.array(lectureParagraphSchema),
});
export type LectureGroupDto = z.infer<typeof lectureGroupSchema>;

export const lecturesResponseSchema = z.object({
  items: z.array(lectureGroupSchema),
});
export type LecturesResponse = z.infer<typeof lecturesResponseSchema>;
