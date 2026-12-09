'use client';

import { useMemo, useState } from 'react';
import { useAdminArticle, type AdminArticleDetail } from '@/entities/article';
import {
  emptyArticleForm,
  formFromArticle,
  isFormEqual,
  validateArticleForm,
  type ArticleFormErrors,
  type ArticleFormValues,
  type FormLocale,
} from './article-form';

export function useArticleEditor(articleId: string | undefined) {
  const articleQuery = useAdminArticle(articleId);
  const article: AdminArticleDetail | undefined = articleQuery.data;

  const baseline = useMemo(
    () => (article ? formFromArticle(article) : emptyArticleForm()),
    [article],
  );
  const [values, setValues] = useState<ArticleFormValues>(baseline);
  const [errors, setErrors] = useState<ArticleFormErrors>({});

  const [syncedBaseline, setSyncedBaseline] = useState(baseline);
  if (syncedBaseline !== baseline) {
    setSyncedBaseline(baseline);
    setValues(baseline);
    setErrors({});
  }

  const slugLocked = article?.slugLocked ?? false;
  const dirty = !isFormEqual(values, baseline);

  const patch = (next: Partial<ArticleFormValues>) =>
    setValues((current) => ({ ...current, ...next }));

  const setLocalized = (field: 'title' | 'summary' | 'body', locale: FormLocale, value: string) =>
    setValues((current) => ({ ...current, [field]: { ...current[field], [locale]: value } }));

  const validate = (): boolean => {
    const next = validateArticleForm(values, slugLocked);
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  return {
    articleQuery,
    article,
    values,
    errors,
    dirty,
    slugLocked,
    patch,
    setLocalized,
    validate,
  };
}
