import { ARTICLE_SLUG_MAX, ARTICLE_SLUG_RE } from '@/shared/config';
import type { AdminArticleDetail, AdminArticleInput, AdminI18nText } from '@/entities/article';

export const FORM_LOCALES = ['uz', 'ru', 'en'] as const;
export type FormLocale = (typeof FORM_LOCALES)[number];

export const NO_TOPIC_VALUE = 'none';
export const PREVIEW_DEBOUNCE_MS = 500;

const TITLE_MIN = 3;
const TITLE_MAX = 200;
const SUMMARY_MIN = 10;
const SUMMARY_MAX = 400;
const BODY_MAX = 50_000;

export type LocalizedValues = Record<FormLocale, string>;

export type ArticleFormValues = {
  slug: string;
  category: string;
  topicId: string;
  authorName: string;
  title: LocalizedValues;
  summary: LocalizedValues;
  body: LocalizedValues;
};

export type ArticleFormErrorKey =
  'slugInvalid' | 'categoryRequired' | 'titleInvalid' | 'summaryInvalid' | 'bodyInvalid';

export type ArticleFormErrors = Partial<Record<ArticleFormErrorKey, true>>;

const emptyLocalized = (): LocalizedValues => ({ uz: '', ru: '', en: '' });

export function emptyArticleForm(): ArticleFormValues {
  return {
    slug: '',
    category: '',
    topicId: NO_TOPIC_VALUE,
    authorName: '',
    title: emptyLocalized(),
    summary: emptyLocalized(),
    body: emptyLocalized(),
  };
}

function toLocalized(text: AdminI18nText): LocalizedValues {
  return { uz: text.uz, ru: text.ru ?? '', en: text.en ?? '' };
}

function fromLocalized(values: LocalizedValues): AdminI18nText {
  const ru = values.ru.trim();
  const en = values.en.trim();
  return { uz: values.uz.trim(), ...(ru ? { ru } : {}), ...(en ? { en } : {}) };
}

export function formFromArticle(article: AdminArticleDetail): ArticleFormValues {
  return {
    slug: article.slug,
    category: article.category,
    topicId: article.relatedTopicId ?? NO_TOPIC_VALUE,
    authorName: article.authorName,
    title: toLocalized(article.title),
    summary: toLocalized(article.summary),
    body: toLocalized(article.body),
  };
}

export function validateArticleForm(
  values: ArticleFormValues,
  slugLocked: boolean,
): ArticleFormErrors {
  const errors: ArticleFormErrors = {};
  const slug = values.slug.trim();
  if (
    !slugLocked &&
    (slug.length === 0 || slug.length > ARTICLE_SLUG_MAX || !ARTICLE_SLUG_RE.test(slug))
  ) {
    errors.slugInvalid = true;
  }
  if (!values.category) {
    errors.categoryRequired = true;
  }
  const title = values.title.uz.trim();
  if (title.length < TITLE_MIN || title.length > TITLE_MAX) {
    errors.titleInvalid = true;
  }
  const summary = values.summary.uz.trim();
  if (summary.length < SUMMARY_MIN || summary.length > SUMMARY_MAX) {
    errors.summaryInvalid = true;
  }
  const body = values.body.uz.trim();
  if (body.length === 0 || values.body.uz.length > BODY_MAX) {
    errors.bodyInvalid = true;
  }
  return errors;
}

export function inputFromForm(values: ArticleFormValues, slugLocked: boolean): AdminArticleInput {
  const authorName = values.authorName.trim();
  return {
    ...(slugLocked ? {} : { slug: values.slug.trim() }),
    category: values.category,
    relatedTopicId: values.topicId === NO_TOPIC_VALUE ? null : values.topicId,
    title: fromLocalized(values.title),
    summary: fromLocalized(values.summary),
    body: fromLocalized(values.body),
    ...(authorName ? { authorName } : {}),
  };
}

export function isFormEqual(a: ArticleFormValues, b: ArticleFormValues): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
