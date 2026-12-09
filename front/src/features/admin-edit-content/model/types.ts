import type { z } from 'zod';

export type ContentFieldKind =
  'text' | 'textarea' | 'i18n' | 'i18nArea' | 'number' | 'select' | 'checkbox';

export type ContentFieldOption = {
  value: string;
  labelKey: string;
};

export type ContentField = {
  name: string;
  kind: ContentFieldKind;
  required?: boolean | undefined;
  nullable?: boolean | undefined;
  maxLength?: number | undefined;
  min?: number | undefined;
  max?: number | undefined;
  options?: readonly ContentFieldOption[] | undefined;
};

export type ContentRow = { id: string };

export type ColumnContext = {
  locale: string;
  t: (key: string, values?: Record<string, string | number>) => string;
};

export type ContentColumn<TItem> = {
  id: string;
  render: (item: TItem, context: ColumnContext) => string;
  className?: string | undefined;
};

export type OrderedListConfig<TItem extends ContentRow> = {
  section: string;
  endpoint: string;
  itemSchema: z.ZodType<TItem>;
  fields: readonly ContentField[];
  columns: readonly ContentColumn<TItem>[];
  getLabel: (item: TItem, locale: string) => string;
  toSource?: ((item: TItem) => Record<string, unknown>) | undefined;
  canCreate?: boolean | undefined;
  canDelete?: boolean | undefined;
};
