import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { buildLocalePath, getArticlesServer, type ArticleListResponse } from '@/entities/article';
import {
  DEFAULT_SITE_URL,
  normalizeArticleCategoryFilter,
  ROUTES,
  SITE_NAME,
} from '@/shared/config';
import { routing, type AppLocale } from '@/shared/i18n';
import { ArticlesView } from '@/views/articles';

const OG_LOCALE_MAP: Readonly<Record<AppLocale, string>> = {
  uz: 'uz_UZ',
  ru: 'ru_RU',
  en: 'en_US',
};

type ArticlesPageProps = Readonly<{
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ kategoriya?: string | string[] | undefined }>;
}>;

export async function generateMetadata({ params }: ArticlesPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'articles' });
  const title = t('metaTitle');
  const description = t('metaDescription');
  const canonicalPath = buildLocalePath(ROUTES.articles, locale);

  return {
    metadataBase: new URL(DEFAULT_SITE_URL),
    title,
    description,
    alternates: {
      canonical: canonicalPath,
      languages: {
        uz: ROUTES.articles,
        ru: `/ru${ROUTES.articles}`,
        en: `/en${ROUTES.articles}`,
        'x-default': ROUTES.articles,
      },
    },
    openGraph: {
      type: 'website',
      title,
      description,
      url: canonicalPath,
      siteName: SITE_NAME,
      locale: OG_LOCALE_MAP[locale],
      images: ['/logo.png'],
    },
    twitter: {
      card: 'summary',
      title,
      description,
      images: ['/logo.png'],
    },
  };
}

export default async function ArticlesPage({ params, searchParams }: ArticlesPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const resolvedSearchParams = await searchParams;
  const initialCategory = normalizeArticleCategoryFilter(resolvedSearchParams.kategoriya);

  let initialData: ArticleListResponse | undefined;
  try {
    initialData = await getArticlesServer({ locale });
  } catch {
    initialData = undefined;
  }

  return <ArticlesView initialData={initialData} initialCategory={initialCategory} />;
}
