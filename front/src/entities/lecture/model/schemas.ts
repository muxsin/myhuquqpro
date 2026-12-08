import { z } from 'zod';
import { I18nTextSchema } from '@/shared/lib';

export const LectureItemSchema = z.object({
  id: z.string().min(1),
  position: z.number().int().nonnegative(),
  heading: I18nTextSchema,
  body: I18nTextSchema,
});

export type LectureItem = z.infer<typeof LectureItemSchema>;
