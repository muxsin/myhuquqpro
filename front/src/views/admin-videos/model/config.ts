import { z } from 'zod';
import { CONTENT_SHORT_TEXT_MAX, type OrderedListConfig } from '@/features/admin-edit-content';
import { I18nTextSchema, pickI18nText } from '@/shared/lib';

const VideoSchema = z.object({
  id: z.string().min(1),
  title: I18nTextSchema,
  topicId: z.string().nullable(),
  youtubeId: z.string().min(1),
});

type AdminVideo = z.infer<typeof VideoSchema>;

export const VIDEOS_CONFIG: OrderedListConfig<AdminVideo> = {
  section: 'videos',
  endpoint: '/admin/videos',
  itemSchema: VideoSchema,
  fields: [
    { name: 'title', kind: 'i18n', maxLength: CONTENT_SHORT_TEXT_MAX },
    { name: 'topicId', kind: 'text', nullable: true, maxLength: 64 },
    { name: 'url', kind: 'text', required: true, maxLength: CONTENT_SHORT_TEXT_MAX },
  ],
  columns: [
    {
      id: 'title',
      render: (item, { locale }) => pickI18nText(item.title, locale),
      className: 'max-w-80 truncate',
    },
    { id: 'topic', render: (item) => item.topicId ?? '—', className: 'whitespace-nowrap' },
    {
      id: 'youtube',
      render: (item) => item.youtubeId,
      className: 'whitespace-nowrap tabular-nums',
    },
  ],
  getLabel: (item, locale) => pickI18nText(item.title, locale),
  toSource: (item) => ({
    ...item,
    url: `https://www.youtube.com/watch?v=${item.youtubeId}`,
  }),
};
