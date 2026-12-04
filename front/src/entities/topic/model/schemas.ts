import { z } from 'zod';
import { I18nTextSchema } from '@/shared/lib';

export const TopicSummarySchema = z.object({
  id: z.string().min(1),
  sort: z.number().int(),
  icon: z.string().min(1),
  name: I18nTextSchema,
  description: I18nTextSchema,
  practiceCount: z.number().int().nonnegative(),
});

export type TopicSummary = z.infer<typeof TopicSummarySchema>;

export const TopicsResponseSchema = z.object({
  topics: z.array(TopicSummarySchema),
});

export type TopicsResponse = z.infer<typeof TopicsResponseSchema>;
