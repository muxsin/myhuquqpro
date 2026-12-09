'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { TextAreaField, TextField } from '@/shared/ui';
import type { ArticleFormErrors, ArticleFormValues, FormLocale } from '../model/article-form';
import { ArticlePreview } from './article-preview';

type ArticleLocaleFieldsProps = {
  renderHtml: (html: string) => ReactNode;
  locale: FormLocale;
  values: ArticleFormValues;
  errors: ArticleFormErrors;
  onChange: (field: 'title' | 'summary' | 'body', locale: FormLocale, value: string) => void;
};

export function ArticleLocaleFields({
  locale,
  values,
  errors,
  onChange,
  renderHtml,
}: ArticleLocaleFieldsProps) {
  const t = useTranslations('admin.articles.editor');
  const isBase = locale === 'uz';

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="flex flex-col gap-4">
        <TextField
          label={t('fieldTitle')}
          value={values.title[locale]}
          onChange={(event) => onChange('title', locale, event.target.value)}
          error={isBase && errors.titleInvalid ? t('errors.titleInvalid') : undefined}
        />
        <TextAreaField
          label={t('fieldSummary')}
          rows={3}
          value={values.summary[locale]}
          onChange={(event) => onChange('summary', locale, event.target.value)}
          error={isBase && errors.summaryInvalid ? t('errors.summaryInvalid') : undefined}
        />
        <TextAreaField
          label={t('fieldBody')}
          rows={18}
          value={values.body[locale]}
          onChange={(event) => onChange('body', locale, event.target.value)}
          error={isBase && errors.bodyInvalid ? t('errors.bodyInvalid') : undefined}
          className="font-mono text-body2-s"
        />
      </div>
      <ArticlePreview markdown={values.body[locale]} renderHtml={renderHtml} />
    </div>
  );
}
