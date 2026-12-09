import { z } from 'zod';
import {
  CONTENT_LONG_TEXT_MAX,
  CONTENT_SHORT_TEXT_MAX,
  type OrderedListConfig,
} from '@/features/admin-edit-content';
import { I18nTextSchema, pickI18nText } from '@/shared/lib';

const CaseSchema = z.object({
  id: z.string().min(1),
  badge: I18nTextSchema,
  title: I18nTextSchema,
  solution: I18nTextSchema,
});

type AdminCase = z.infer<typeof CaseSchema>;

export const CONSULTING_CONFIG: OrderedListConfig<AdminCase> = {
  section: 'consulting',
  endpoint: '/admin/consulting',
  itemSchema: CaseSchema,
  fields: [
    { name: 'badge', kind: 'i18n', maxLength: CONTENT_SHORT_TEXT_MAX },
    { name: 'title', kind: 'i18n', maxLength: CONTENT_SHORT_TEXT_MAX },
    { name: 'solution', kind: 'i18nArea', maxLength: CONTENT_LONG_TEXT_MAX },
  ],
  columns: [
    {
      id: 'badge',
      render: (item, { locale }) => pickI18nText(item.badge, locale),
      className: 'max-w-48 truncate',
    },
    {
      id: 'title',
      render: (item, { locale }) => pickI18nText(item.title, locale),
      className: 'max-w-80 truncate',
    },
  ],
  getLabel: (item, locale) => pickI18nText(item.title, locale),
};
