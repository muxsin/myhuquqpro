import { z } from 'zod';
import { i18nTextSchema } from '../../core/db/types.js';

export const topicsQuerySchema = z.object({});

export const topicSummarySchema = z.object({
  id: z.string().min(1),
  sort: z.number().int(),
  icon: z.string().min(1),
  name: i18nTextSchema,
  description: i18nTextSchema,
  practiceCount: z.number().int().nonnegative(),
});

export type TopicSummary = z.infer<typeof topicSummarySchema>;

export const topicsResponseSchema = z.object({
  topics: z.array(topicSummarySchema),
});

export type TopicsResponse = z.infer<typeof topicsResponseSchema>;
