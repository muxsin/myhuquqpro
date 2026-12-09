import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getArticlesServer, type ArticleListResponse } from '@/entities/article';
import { normalizeArticleCategoryFilter, ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { breadcrumbJsonLd, buildLocalePath, buildMetadata, JsonLd } from '@/shared/lib';
import { ArticlesView } from '@/views/articles';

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
  return buildMetadata({
    locale,
    path: ROUTES.articles,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default async function ArticlesPage({ params, searchParams }: ArticlesPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const [resolvedSearchParams, initialData, tNav] = await Promise.all([
    searchParams,
    getArticlesServer({ locale }).catch((): ArticleListResponse | undefined => undefined),
    getTranslations({ locale, namespace: 'nav' }),
  ]);
  const initialCategory = normalizeArticleCategoryFilter(resolvedSearchParams.kategoriya);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: tNav('home'), url: buildLocalePath(ROUTES.home, locale) },
          { name: tNav('articles'), url: buildLocalePath(ROUTES.articles, locale) },
        ])}
      />
      <ArticlesView initialData={initialData} initialCategory={initialCategory} />
    </>
  );
}
