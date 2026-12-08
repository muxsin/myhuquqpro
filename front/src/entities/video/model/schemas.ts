import { z } from 'zod';
import { I18nTextSchema } from '@/shared/lib';

export const VideoItemSchema = z.object({
  id: z.string().min(1),
  title: I18nTextSchema,
  topicId: z.string().min(1).nullable(),
  topicName: I18nTextSchema.nullable(),
  youtubeId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
  position: z.number().int().nonnegative(),
  createdAt: z.string(),
});

export type VideoItem = z.infer<typeof VideoItemSchema>;

export const VideosResponseSchema = z.object({
  items: z.array(VideoItemSchema),
});

export type VideosResponse = z.infer<typeof VideosResponseSchema>;
