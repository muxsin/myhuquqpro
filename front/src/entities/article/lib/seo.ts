import {
  ARTICLE_JOURNAL_TITLE,
  ARTICLE_META_DESCRIPTION_MAX,
  DEFAULT_SITE_URL,
  ROUTES,
  SITE_NAME,
} from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import type { ArticleCard, ArticleDetail } from '../model/schemas';

function normalizeSiteUrl(siteUrl: string): string {
  return siteUrl.endsWith('/') ? siteUrl.slice(0, -1) : siteUrl;
}

export function buildLocalePath(path: string, locale: AppLocale): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (locale === 'uz') {
    return normalizedPath;
  }
  return normalizedPath === '/' ? `/${locale}` : `/${locale}${normalizedPath}`;
}

export function truncateMetaDescription(
  summary: string,
  maxLength = ARTICLE_META_DESCRIPTION_MAX,
): string {
  const cleaned = summary.trim().replace(/\s+/g, ' ');
  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  const sliceLimit = Math.max(1, maxLength - 1);
  const sliced = cleaned.slice(0, sliceLimit);
  const lastSpace = sliced.lastIndexOf(' ');
  const clipped = lastSpace > Math.floor(sliceLimit * 0.5) ? sliced.slice(0, lastSpace) : sliced;
  return `${clipped.replace(/[\s.,;:!?-]+$/u, '')}…`;
}

export function formatHighwireDate(isoDate: string | null | undefined): string {
  if (!isoDate) {
    return '';
  }
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tashkent',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(parsed);

  const year = parts.find((part) => part.type === 'year')?.value ?? '';
  const month = parts.find((part) => part.type === 'month')?.value ?? '';
  const day = parts.find((part) => part.type === 'day')?.value ?? '';
  return year && month && day ? `${year}/${month}/${day}` : '';
}

export function buildArticleCanonicalUrl(
  slug: string,
  locale: AppLocale,
  siteUrl = DEFAULT_SITE_URL,
): string {
  const base = normalizeSiteUrl(siteUrl);
  return `${base}${buildLocalePath(ROUTES.articleDetail(slug), locale)}`;
}

export function buildArticleHreflangs(
  slug: string,
  siteUrl = DEFAULT_SITE_URL,
): Readonly<Record<'uz' | 'ru' | 'en' | 'x-default', string>> {
  const uzUrl = buildArticleCanonicalUrl(slug, 'uz', siteUrl);
  return {
    uz: uzUrl,
    ru: buildArticleCanonicalUrl(slug, 'ru', siteUrl),
    en: buildArticleCanonicalUrl(slug, 'en', siteUrl),
    'x-default': uzUrl,
  };
}

export type BuildArticleJsonLdInput = Readonly<{
  article: ArticleDetail | ArticleCard;
  locale: AppLocale;
  homeLabel: string;
  articlesLabel: string;
  siteUrl?: string | undefined;
}>;

export function buildArticleJsonLd({
  article,
  locale,
  homeLabel,
  articlesLabel,
  siteUrl = DEFAULT_SITE_URL,
}: BuildArticleJsonLdInput) {
  const base = normalizeSiteUrl(siteUrl);
  const canonicalUrl = buildArticleCanonicalUrl(article.slug, locale, base);
  const homeUrl = `${base}${buildLocalePath(ROUTES.home, locale)}`;
  const articlesUrl = `${base}${buildLocalePath(ROUTES.articles, locale)}`;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ScholarlyArticle',
        headline: article.title,
        description: truncateMetaDescription(article.summary),
        author: {
          '@type': 'Person',
          name: article.authorName,
        },
        publisher: {
          '@type': 'Organization',
          name: SITE_NAME,
          url: base,
        },
        datePublished: article.publishedAt ?? article.updatedAt,
        dateModified: article.updatedAt,
        inLanguage: locale,
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': canonicalUrl,
        },
        url: canonicalUrl,
        isPartOf: {
          '@type': 'Periodical',
          name: ARTICLE_JOURNAL_TITLE,
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: homeLabel,
            item: homeUrl,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: articlesLabel,
            item: articlesUrl,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: article.title,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
