import { z } from 'zod';
import {
  CONTENT_LONG_TEXT_MAX,
  CONTENT_SHORT_TEXT_MAX,
  type OrderedListConfig,
} from '@/features/admin-edit-content';
import { I18nTextSchema, pickI18nText } from '@/shared/lib';

const CheatsheetSchema = z.object({
  id: z.string().min(1),
  topic: I18nTextSchema,
  metric: I18nTextSchema,
  rule: I18nTextSchema,
});

type AdminCheatsheetItem = z.infer<typeof CheatsheetSchema>;

export const CHEATSHEET_CONFIG: OrderedListConfig<AdminCheatsheetItem> = {
  section: 'cheatsheet',
  endpoint: '/admin/cheatsheet',
  itemSchema: CheatsheetSchema,
  fields: [
    { name: 'topic', kind: 'i18n', maxLength: CONTENT_SHORT_TEXT_MAX },
    { name: 'metric', kind: 'i18n', maxLength: CONTENT_SHORT_TEXT_MAX },
    { name: 'rule', kind: 'i18nArea', maxLength: CONTENT_LONG_TEXT_MAX },
  ],
  columns: [
    {
      id: 'topic',
      render: (item, { locale }) => pickI18nText(item.topic, locale),
      className: 'max-w-64 truncate',
    },
    {
      id: 'metric',
      render: (item, { locale }) => pickI18nText(item.metric, locale),
      className: 'max-w-64 truncate',
    },
  ],
  getLabel: (item, locale) => pickI18nText(item.topic, locale),
};
