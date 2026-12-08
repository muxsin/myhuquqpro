import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import {
  buildArticleCanonicalUrl,
  buildArticleHreflangs,
  buildArticleJsonLd,
  formatHighwireDate,
  getArticleBySlugServer,
  serializeJsonLd,
  truncateMetaDescription,
} from '@/entities/article';
import { ApiError } from '@/shared/api';
import {
  ARTICLE_JOURNAL_TITLE,
  ARTICLE_SLUG_MAX,
  ARTICLE_SLUG_RE,
  DEFAULT_SITE_URL,
  SITE_NAME,
} from '@/shared/config';
import { routing, type AppLocale } from '@/shared/i18n';
import { isSafeRouteSegment } from '@/shared/lib';
import { ArticleView } from '@/views/article';

const OG_LOCALE_MAP: Readonly<Record<AppLocale, string>> = {
  uz: 'uz_UZ',
  ru: 'ru_RU',
  en: 'en_US',
};

type ArticlePageProps = Readonly<{
  params: Promise<{ locale: string; slug: string }>;
}>;

function isValidArticleSlug(slug: string): boolean {
  return isSafeRouteSegment(slug) && slug.length <= ARTICLE_SLUG_MAX && ARTICLE_SLUG_RE.test(slug);
}

const loadArticle = cache(async (slug: string, locale: AppLocale) => {
  try {
    return await getArticleBySlugServer(slug, { locale });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
});

export async function generateMetadata({ params }: ArticlePageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale) || !isValidArticleSlug(slug)) {
    return {};
  }

  let data;
  try {
    data = await loadArticle(slug, locale);
  } catch {
    return {};
  }

  if (!data) {
    return {};
  }

  const { article } = data;
  const description = truncateMetaDescription(article.summary);
  const canonicalUrl = buildArticleCanonicalUrl(article.slug, locale);
  const publicationDate = formatHighwireDate(article.publishedAt ?? article.updatedAt);

  return {
    metadataBase: new URL(DEFAULT_SITE_URL),
    title: `${article.title} — ${SITE_NAME}`,
    description,
    alternates: {
      canonical: canonicalUrl,
      languages: buildArticleHreflangs(article.slug),
    },
    openGraph: {
      type: 'article',
      title: article.title,
      description,
      url: canonicalUrl,
      siteName: SITE_NAME,
      locale: OG_LOCALE_MAP[locale],
      ...(article.publishedAt ? { publishedTime: article.publishedAt } : {}),
      modifiedTime: article.updatedAt,
      authors: [article.authorName],
      images: ['/logo.png'],
    },
    twitter: {
      card: 'summary_large_image',
      title: article.title,
      description,
      images: ['/logo.png'],
    },
    other: {
      citation_title: article.title,
      citation_author: article.authorName,
      ...(publicationDate ? { citation_publication_date: publicationDate } : {}),
      citation_journal_title: ARTICLE_JOURNAL_TITLE,
      citation_language: article.contentLocale,
    },
  };
}

export default async function ArticlePage({ params }: ArticlePageProps) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale) || !isValidArticleSlug(slug)) {
    notFound();
  }

  setRequestLocale(locale);

  const data = await loadArticle(slug, locale);
  if (!data) {
    notFound();
  }

  const tNav = await getTranslations({ locale, namespace: 'nav' });
  const jsonLd = buildArticleJsonLd({
    article: data.article,
    locale,
    homeLabel: tNav('home'),
    articlesLabel: tNav('articles'),
  });

  return (
    <>
      <script type="application/ld+json">{serializeJsonLd(jsonLd)}</script>
      <ArticleView article={data.article} related={data.related} />
    </>
  );
}
