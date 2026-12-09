'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useTopics } from '@/entities/topic';
import { ARTICLE_CATEGORY_KEYS } from '@/shared/config';
import { pickI18nText } from '@/shared/lib';
import { SelectField, TextField } from '@/shared/ui';
import {
  NO_TOPIC_VALUE,
  type ArticleFormErrors,
  type ArticleFormValues,
} from '../model/article-form';

type ArticleMetaFieldsProps = {
  values: ArticleFormValues;
  errors: ArticleFormErrors;
  slugLocked: boolean;
  onChange: (patch: Partial<ArticleFormValues>) => void;
};

export function ArticleMetaFields({
  values,
  errors,
  slugLocked,
  onChange,
}: ArticleMetaFieldsProps) {
  const t = useTranslations('admin.articles.editor');
  const tArticles = useTranslations('articles');
  const locale = useLocale();
  const { topics } = useTopics();

  const categoryOptions = ARTICLE_CATEGORY_KEYS.map((key) => ({
    value: key,
    label: tArticles(`categories.${key}`),
  }));
  const topicOptions = [
    { value: NO_TOPIC_VALUE, label: t('topicNone') },
    ...topics.map((topic) => ({ value: topic.id, label: pickI18nText(topic.name, locale) })),
  ];

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <TextField
        label={t('slug')}
        value={values.slug}
        disabled={slugLocked}
        onChange={(event) => onChange({ slug: event.target.value })}
        error={errors.slugInvalid ? t('errors.slugInvalid') : undefined}
        helperText={slugLocked ? t('slugLocked') : t('slugHelp')}
      />
      <TextField
        label={t('author')}
        value={values.authorName}
        onChange={(event) => onChange({ authorName: event.target.value })}
      />
      <SelectField
        label={t('category')}
        placeholder={t('categoryPlaceholder')}
        options={categoryOptions}
        value={values.category}
        onValueChange={(category) => onChange({ category })}
        error={errors.categoryRequired ? t('errors.categoryRequired') : undefined}
      />
      <SelectField
        label={t('topic')}
        options={topicOptions}
        value={values.topicId}
        onValueChange={(topicId) => onChange({ topicId })}
      />
    </div>
  );
}
