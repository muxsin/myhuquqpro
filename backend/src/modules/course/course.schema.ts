import { z } from 'zod';
import { ATTEMPT_GRADES } from '../../core/attempts/policy.js';
import { CERTIFICATE_CODE_RE } from '../../core/config/constants.js';
import { i18nTextSchema } from '../../core/db/types.js';

export const courseTopicParamsSchema = z.object({
  topicId: z.string().trim().min(1).max(64),
});
export type CourseTopicParams = z.infer<typeof courseTopicParamsSchema>;

export const certificateCodeParamsSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(CERTIFICATE_CODE_RE, { error: 'Invalid certificate code' }),
});
export type CertificateCodeParams = z.infer<typeof certificateCodeParamsSchema>;

export const courseTopicSchema = z.object({
  id: z.string().min(1),
  sort: z.number().int(),
  icon: z.string().min(1),
  name: i18nTextSchema,
  description: i18nTextSchema,
});
export type CourseTopic = z.infer<typeof courseTopicSchema>;

export const courseLectureSchema = z.object({
  id: z.string().min(1),
  position: z.number().int().nonnegative(),
  heading: i18nTextSchema,
  body: i18nTextSchema,
});
export type CourseLecture = z.infer<typeof courseLectureSchema>;

export const cachedTopicLecturesSchema = z.object({
  topic: courseTopicSchema,
  lectures: z.array(courseLectureSchema),
});
export type CachedTopicLectures = z.infer<typeof cachedTopicLecturesSchema>;

export const courseProgressSchema = z.object({
  readAt: z.string().nullable(),
  s2Best: z.number().int().min(0).max(100).nullable(),
  s2PassedAt: z.string().nullable(),
  s3Best: z.number().int().min(0).max(100).nullable(),
  s3PassedAt: z.string().nullable(),
});
export type CourseProgressView = z.infer<typeof courseProgressSchema>;

export const courseStagesSchema = z.object({
  s1Read: z.boolean(),
  s2Unlocked: z.boolean(),
  s2Passed: z.boolean(),
  s3Unlocked: z.boolean(),
  s3Passed: z.boolean(),
});
export type CourseStagesView = z.infer<typeof courseStagesSchema>;

export const courseListItemSchema = courseTopicSchema.extend({
  progress: courseProgressSchema,
  certificateCode: z.string().nullable(),
});
export type CourseListItem = z.infer<typeof courseListItemSchema>;

export const courseListResponseSchema = z.object({
  topics: z.array(courseListItemSchema),
});
export type CourseListResponse = z.infer<typeof courseListResponseSchema>;

export const courseWorkspaceResponseSchema = z.object({
  topic: courseTopicSchema,
  lectures: z.array(courseLectureSchema),
  progress: courseProgressSchema,
  stages: courseStagesSchema,
  certificateCode: z.string().nullable(),
});
export type CourseWorkspaceResponse = z.infer<typeof courseWorkspaceResponseSchema>;

export const markCourseReadResponseSchema = z.object({
  progress: courseProgressSchema,
});
export type MarkCourseReadResponse = z.infer<typeof markCourseReadResponseSchema>;

export const publicCertificateSchema = z.object({
  publicCode: z.string().regex(CERTIFICATE_CODE_RE),
  holderName: z.string().min(1),
  topicId: z.string().min(1),
  topicName: i18nTextSchema,
  percent: z.number().int().min(0).max(100),
  grade: z.enum(ATTEMPT_GRADES),
  issuedAt: z.string(),
});
export type PublicCertificateView = z.infer<typeof publicCertificateSchema>;

export const myCertificateItemSchema = z.object({
  id: z.string().min(1),
  publicCode: z.string().regex(CERTIFICATE_CODE_RE),
  topicId: z.string().min(1),
  topicName: i18nTextSchema,
  attemptId: z.string().min(1),
  holderName: z.string().min(1),
  percent: z.number().int().min(0).max(100),
  grade: z.enum(ATTEMPT_GRADES),
  issuedAt: z.string(),
});
export type MyCertificateItem = z.infer<typeof myCertificateItemSchema>;

export const myCertificatesResponseSchema = z.object({
  items: z.array(myCertificateItemSchema),
});
export type MyCertificatesResponse = z.infer<typeof myCertificatesResponseSchema>;
