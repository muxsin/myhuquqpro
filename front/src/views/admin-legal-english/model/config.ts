import { z } from 'zod';
import { CONTENT_SHORT_TEXT_MAX, type OrderedListConfig } from '@/features/admin-edit-content';
import { I18nTextSchema, pickI18nText } from '@/shared/lib';

const TermSchema = z.object({
  id: z.string().min(1),
  en: z.string(),
  translation: I18nTextSchema,
  category: z.string(),
  example: z.string().nullable(),
});

const CollocationSchema = z.object({
  id: z.string().min(1),
  phrase: z.string(),
  meaning: I18nTextSchema,
});

type AdminTerm = z.infer<typeof TermSchema>;
type AdminCollocation = z.infer<typeof CollocationSchema>;

export const TERMS_CONFIG: OrderedListConfig<AdminTerm> = {
  section: 'legalEnglish.terms',
  endpoint: '/admin/legal-english/terms',
  itemSchema: TermSchema,
  fields: [
    { name: 'en', kind: 'text', required: true, maxLength: CONTENT_SHORT_TEXT_MAX },
    { name: 'translation', kind: 'i18n', maxLength: CONTENT_SHORT_TEXT_MAX },
    { name: 'category', kind: 'text', required: true, maxLength: CONTENT_SHORT_TEXT_MAX },
    { name: 'example', kind: 'text', nullable: true, maxLength: CONTENT_SHORT_TEXT_MAX },
  ],
  columns: [
    { id: 'en', render: (item) => item.en, className: 'max-w-64 truncate' },
    {
      id: 'translation',
      render: (item, { locale }) => pickI18nText(item.translation, locale),
      className: 'max-w-64 truncate',
    },
    { id: 'category', render: (item) => item.category, className: 'whitespace-nowrap' },
  ],
  getLabel: (item) => item.en,
};

export const COLLOCATIONS_CONFIG: OrderedListConfig<AdminCollocation> = {
  section: 'legalEnglish.collocations',
  endpoint: '/admin/legal-english/collocations',
  itemSchema: CollocationSchema,
  fields: [
    { name: 'phrase', kind: 'text', required: true, maxLength: CONTENT_SHORT_TEXT_MAX },
    { name: 'meaning', kind: 'i18n', maxLength: CONTENT_SHORT_TEXT_MAX },
  ],
  columns: [
    { id: 'phrase', render: (item) => item.phrase, className: 'max-w-64 truncate' },
    {
      id: 'meaning',
      render: (item, { locale }) => pickI18nText(item.meaning, locale),
      className: 'max-w-80 truncate',
    },
  ],
  getLabel: (item) => item.phrase,
};
