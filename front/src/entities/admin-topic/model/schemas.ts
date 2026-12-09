import { z } from 'zod';
import { I18nTextSchema } from '@/shared/lib';

export const ADMIN_TOPIC_ID_RE = /^[a-z0-9_]{1,40}$/;
export const ADMIN_TOPIC_ICON_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const ADMIN_TOPIC_ICON_MAX = 40;
export const ADMIN_TOPIC_SORT_MAX = 10_000;
export const ADMIN_TOPIC_NAME_MAX = 200;
export const ADMIN_TOPIC_DESCRIPTION_MAX = 1_000;

export const AdminTopicSchema = z.object({
  id: z.string().min(1),
  sort: z.number().int(),
  icon: z.string(),
  name: I18nTextSchema,
  description: I18nTextSchema,
  questionCount: z.number().int().nonnegative(),
  lectureCount: z.number().int().nonnegative(),
});
export type AdminTopic = z.infer<typeof AdminTopicSchema>;

export const AdminTopicListResponseSchema = z.object({ items: z.array(AdminTopicSchema) });
export type AdminTopicListResponse = z.infer<typeof AdminTopicListResponseSchema>;

export const AdminTopicResponseSchema = z.object({ topic: AdminTopicSchema });

export const AdminOkResponseSchema = z.object({ ok: z.literal(true) });

export type AdminTopicInput = {
  sort: number;
  icon: string;
  name: { uz: string; ru?: string; en?: string };
  description: { uz: string; ru?: string; en?: string };
};

export type AdminTopicCreateInput = AdminTopicInput & { id: string };
