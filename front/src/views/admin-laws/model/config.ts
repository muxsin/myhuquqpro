import { z } from 'zod';
import {
  CONTENT_SHORT_TEXT_MAX,
  CONTENT_URL_MAX,
  type OrderedListConfig,
} from '@/features/admin-edit-content';
import { I18nTextSchema, pickI18nText } from '@/shared/lib';

const LawSchema = z.object({
  id: z.string().min(1),
  number: z.string(),
  title: I18nTextSchema,
  url: z.string(),
});

type AdminLaw = z.infer<typeof LawSchema>;

export const LAWS_CONFIG: OrderedListConfig<AdminLaw> = {
  section: 'laws',
  endpoint: '/admin/laws',
  itemSchema: LawSchema,
  fields: [
    { name: 'number', kind: 'text', required: true, maxLength: CONTENT_SHORT_TEXT_MAX },
    { name: 'title', kind: 'i18n', maxLength: CONTENT_SHORT_TEXT_MAX },
    { name: 'url', kind: 'text', required: true, maxLength: CONTENT_URL_MAX },
  ],
  columns: [
    { id: 'number', render: (item) => item.number, className: 'whitespace-nowrap' },
    {
      id: 'title',
      render: (item, { locale }) => pickI18nText(item.title, locale),
      className: 'max-w-80 truncate',
    },
    { id: 'url', render: (item) => item.url, className: 'max-w-64 truncate' },
  ],
  getLabel: (item, locale) => `${item.number} ${pickI18nText(item.title, locale)}`,
};
