import { z } from 'zod';
import { I18nTextSchema } from '@/shared/lib';

export const LectureItemSchema = z.object({
  id: z.string().min(1),
  position: z.number().int().nonnegative(),
  heading: I18nTextSchema,
  body: I18nTextSchema,
});

export type LectureItem = z.infer<typeof LectureItemSchema>;

export const AudioLectureParagraphSchema = z.object({
  position: z.number().int().nonnegative(),
  heading: I18nTextSchema,
  body: I18nTextSchema,
});

export type AudioLectureParagraph = z.infer<typeof AudioLectureParagraphSchema>;

export const AudioLectureSchema = z.object({
  topicId: z.string().min(1),
  topicName: I18nTextSchema,
  sort: z.number().int().nonnegative(),
  paragraphs: z.array(AudioLectureParagraphSchema),
});

export type AudioLecture = z.infer<typeof AudioLectureSchema>;

export const LecturesResponseSchema = z.object({
  items: z.array(AudioLectureSchema),
});

export type LecturesResponse = z.infer<typeof LecturesResponseSchema>;
