import { z } from 'zod';
import { I18nTextSchema } from '@/shared/lib';

export const CourseTopicSchema = z.object({
  id: z.string().min(1),
  sort: z.number().int(),
  icon: z.string().min(1),
  name: I18nTextSchema,
  description: I18nTextSchema,
});
export type CourseTopic = z.infer<typeof CourseTopicSchema>;

export const CourseLectureSchema = z.object({
  id: z.string().min(1),
  position: z.number().int().nonnegative(),
  heading: I18nTextSchema,
  body: I18nTextSchema,
});
export type CourseLecture = z.infer<typeof CourseLectureSchema>;

export const CourseProgressSchema = z.object({
  readAt: z.string().nullable(),
  s2Best: z.number().int().min(0).max(100).nullable(),
  s2PassedAt: z.string().nullable(),
  s3Best: z.number().int().min(0).max(100).nullable(),
  s3PassedAt: z.string().nullable(),
});
export type CourseProgress = z.infer<typeof CourseProgressSchema>;

export const CourseStagesSchema = z.object({
  s1Read: z.boolean(),
  s2Unlocked: z.boolean(),
  s2Passed: z.boolean(),
  s3Unlocked: z.boolean(),
  s3Passed: z.boolean(),
});
export type CourseStagesView = z.infer<typeof CourseStagesSchema>;

export const CourseListItemSchema = CourseTopicSchema.extend({
  progress: CourseProgressSchema,
  certificateCode: z.string().nullable(),
});
export type CourseListItem = z.infer<typeof CourseListItemSchema>;

export const CourseListResponseSchema = z.object({
  topics: z.array(CourseListItemSchema),
});
export type CourseListResponse = z.infer<typeof CourseListResponseSchema>;

export const CourseWorkspaceResponseSchema = z.object({
  topic: CourseTopicSchema,
  lectures: z.array(CourseLectureSchema),
  progress: CourseProgressSchema,
  stages: CourseStagesSchema,
  certificateCode: z.string().nullable(),
});
export type CourseWorkspaceResponse = z.infer<typeof CourseWorkspaceResponseSchema>;

export const MarkCourseReadResponseSchema = z.object({
  progress: CourseProgressSchema,
});
export type MarkCourseReadResponse = z.infer<typeof MarkCourseReadResponseSchema>;
