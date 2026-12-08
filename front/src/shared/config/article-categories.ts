export const ARTICLE_CATEGORY_KEYS = [
  'milliy-sertifikat',
  'konstitutsiya',
  'davlat-va-huquq-nazariyasi',
  'fuqarolik-huquqi',
  'oila-huquqi',
  'mehnat-huquqi',
  'mamuriy-huquq',
  'jinoyat-huquqi',
  'ekologiya-huquqi',
  'xalqaro-huquq',
  'huquqiy-maslahat',
] as const;

export type ArticleCategoryKey = (typeof ARTICLE_CATEGORY_KEYS)[number];

export type ArticleFilterKey = 'all' | ArticleCategoryKey;

export type ArticleCategoryIconKey =
  | 'award'
  | 'landmark'
  | 'scale'
  | 'file-text'
  | 'users'
  | 'briefcase'
  | 'shield'
  | 'gavel'
  | 'leaf'
  | 'globe'
  | 'book-open';

export type ArticleCategoryLabelKey = `categories.${ArticleCategoryKey}`;
export type ArticleFilterLabelKey = 'allCategory' | ArticleCategoryLabelKey;

export type ArticleCategoryDefinition = Readonly<{
  defaultRelatedTopicId: string;
  icon: ArticleCategoryIconKey;
  labelKey: ArticleCategoryLabelKey;
}>;

export const ARTICLE_CATEGORIES: Readonly<Record<ArticleCategoryKey, ArticleCategoryDefinition>> = {
  'milliy-sertifikat': {
    defaultRelatedTopicId: 'konstitutsiya',
    icon: 'award',
    labelKey: 'categories.milliy-sertifikat',
  },
  konstitutsiya: {
    defaultRelatedTopicId: 'konstitutsiya',
    icon: 'landmark',
    labelKey: 'categories.konstitutsiya',
  },
  'davlat-va-huquq-nazariyasi': {
    defaultRelatedTopicId: 'nazariya',
    icon: 'scale',
    labelKey: 'categories.davlat-va-huquq-nazariyasi',
  },
  'fuqarolik-huquqi': {
    defaultRelatedTopicId: 'fuqarolik',
    icon: 'file-text',
    labelKey: 'categories.fuqarolik-huquqi',
  },
  'oila-huquqi': {
    defaultRelatedTopicId: 'oila',
    icon: 'users',
    labelKey: 'categories.oila-huquqi',
  },
  'mehnat-huquqi': {
    defaultRelatedTopicId: 'mehnat',
    icon: 'briefcase',
    labelKey: 'categories.mehnat-huquqi',
  },
  'mamuriy-huquq': {
    defaultRelatedTopicId: 'mamuriy',
    icon: 'shield',
    labelKey: 'categories.mamuriy-huquq',
  },
  'jinoyat-huquqi': {
    defaultRelatedTopicId: 'jinoyat',
    icon: 'gavel',
    labelKey: 'categories.jinoyat-huquqi',
  },
  'ekologiya-huquqi': {
    defaultRelatedTopicId: 'ekologiya',
    icon: 'leaf',
    labelKey: 'categories.ekologiya-huquqi',
  },
  'xalqaro-huquq': {
    defaultRelatedTopicId: 'xalqaro',
    icon: 'globe',
    labelKey: 'categories.xalqaro-huquq',
  },
  'huquqiy-maslahat': {
    defaultRelatedTopicId: 'fuqarolik',
    icon: 'book-open',
    labelKey: 'categories.huquqiy-maslahat',
  },
};

export type ArticleFilterChip = Readonly<{
  key: ArticleFilterKey;
  labelKey: ArticleFilterLabelKey;
}>;

export const ARTICLE_FILTER_CHIPS: readonly ArticleFilterChip[] = [
  { key: 'all', labelKey: 'allCategory' },
  ...ARTICLE_CATEGORY_KEYS.map((key) => ({
    key,
    labelKey: ARTICLE_CATEGORIES[key].labelKey,
  })),
];

export function normalizeArticleCategoryFilter(
  rawCategory: string | readonly string[] | null | undefined,
): ArticleFilterKey {
  const value = Array.isArray(rawCategory) ? rawCategory[0] : rawCategory;
  if (typeof value !== 'string') {
    return 'all';
  }
  const normalized = value.trim().toLowerCase();
  if ((ARTICLE_CATEGORY_KEYS as readonly string[]).includes(normalized)) {
    return normalized as ArticleCategoryKey;
  }
  return 'all';
}

export const ARTICLE_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const ARTICLE_SLUG_MAX = 120;
export const ARTICLES_REVALIDATE_SECONDS = 3_600;
export const ARTICLES_CACHE_TAG = 'articles';
export const ARTICLE_META_DESCRIPTION_MAX = 155;
export const ARTICLE_JOURNAL_TITLE = 'MyHuquqPro.uz';
export const ARTICLE_PAID_SERVICE_PRICE_UZS = 149_000;
export const ARTICLES_FETCH_SIZE = 50;

export function articleCacheTag(slug: string): string {
  return `article:${slug}`;
}
