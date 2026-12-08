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

export type ArticleCategoryLabels = {
  readonly uz: string;
  readonly ru: string;
  readonly en: string;
};

export type ArticleCategoryDefinition = {
  readonly defaultRelatedTopicId: string;
  readonly labels: ArticleCategoryLabels;
};

export const ARTICLE_CATEGORIES: Readonly<Record<ArticleCategoryKey, ArticleCategoryDefinition>> = {
  'milliy-sertifikat': {
    defaultRelatedTopicId: 'konstitutsiya',
    labels: {
      uz: 'Milliy sertifikat',
      ru: 'Национальный сертификат',
      en: 'National certificate',
    },
  },
  konstitutsiya: {
    defaultRelatedTopicId: 'konstitutsiya',
    labels: {
      uz: 'Konstitutsiya',
      ru: 'Конституция',
      en: 'Constitution',
    },
  },
  'davlat-va-huquq-nazariyasi': {
    defaultRelatedTopicId: 'nazariya',
    labels: {
      uz: 'Davlat va huquq nazariyasi',
      ru: 'Теория государства и права',
      en: 'Theory of state and law',
    },
  },
  'fuqarolik-huquqi': {
    defaultRelatedTopicId: 'fuqarolik',
    labels: {
      uz: 'Fuqarolik huquqi',
      ru: 'Гражданское право',
      en: 'Civil law',
    },
  },
  'oila-huquqi': {
    defaultRelatedTopicId: 'oila',
    labels: {
      uz: 'Oila huquqi',
      ru: 'Семейное право',
      en: 'Family law',
    },
  },
  'mehnat-huquqi': {
    defaultRelatedTopicId: 'mehnat',
    labels: {
      uz: 'Mehnat huquqi',
      ru: 'Трудовое право',
      en: 'Labor law',
    },
  },
  'mamuriy-huquq': {
    defaultRelatedTopicId: 'mamuriy',
    labels: {
      uz: 'Maʼmuriy huquq',
      ru: 'Административное право',
      en: 'Administrative law',
    },
  },
  'jinoyat-huquqi': {
    defaultRelatedTopicId: 'jinoyat',
    labels: {
      uz: 'Jinoyat huquqi',
      ru: 'Уголовное право',
      en: 'Criminal law',
    },
  },
  'ekologiya-huquqi': {
    defaultRelatedTopicId: 'ekologiya',
    labels: {
      uz: 'Ekologiya huquqi',
      ru: 'Экологическое право',
      en: 'Environmental law',
    },
  },
  'xalqaro-huquq': {
    defaultRelatedTopicId: 'xalqaro',
    labels: {
      uz: 'Xalqaro huquq',
      ru: 'Международное право',
      en: 'International law',
    },
  },
  'huquqiy-maslahat': {
    defaultRelatedTopicId: 'fuqarolik',
    labels: {
      uz: 'Huquqiy maslahat',
      ru: 'Юридическая консультация',
      en: 'Legal advice',
    },
  },
};

export const ARTICLE_LEGACY_CATEGORY_MAP: Readonly<Record<string, ArticleCategoryKey>> = {
  'Milliy sertifikat': 'milliy-sertifikat',
  Konstitutsiya: 'konstitutsiya',
  'Davlat va huquq nazariyasi': 'davlat-va-huquq-nazariyasi',
  'Fuqarolik huquqi': 'fuqarolik-huquqi',
  'Oila huquqi': 'oila-huquqi',
  'Mehnat huquqi': 'mehnat-huquqi',
  "Ma'muriy huquq": 'mamuriy-huquq',
  'Maʼmuriy huquq': 'mamuriy-huquq',
  'Jinoyat huquqi': 'jinoyat-huquqi',
  'Ekologiya huquqi': 'ekologiya-huquqi',
  'Xalqaro huquq': 'xalqaro-huquq',
  'Huquqiy maslahat': 'huquqiy-maslahat',
};

export const ARTICLE_WORDS_PER_MINUTE = 120;
export const ARTICLE_TITLE_MIN = 3;
export const ARTICLE_TITLE_MAX = 200;
export const ARTICLE_SUMMARY_MIN = 10;
export const ARTICLE_SUMMARY_MAX = 400;
export const ARTICLE_BODY_MAX = 50_000;
export const ARTICLE_AUTHOR_MAX = 120;
export const ARTICLE_DEFAULT_AUTHOR = 'Nodirbek Jalilov';
export const ARTICLE_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const ARTICLE_SLUG_MAX = 120;
export const ARTICLE_LIST_CACHE_PREFIX = 'mhp:articles:list:';
export const ARTICLE_SLUG_CACHE_PREFIX = 'mhp:articles:slug:';
export const ARTICLE_CACHE_TTL_SECONDS = 600;
export const ARTICLE_RELATED_LIMIT = 3;
export const ARTICLE_PAGE_SIZE_DEFAULT = 20;
export const ARTICLE_PAGE_SIZE_MAX = 50;
export const ARTICLE_ADMIN_RATE_LIMIT = 60;
export const ARTICLE_ADMIN_JSON_BODY_LIMIT = '256kb';
