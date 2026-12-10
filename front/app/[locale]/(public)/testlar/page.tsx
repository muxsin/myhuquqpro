import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getTopicsServer, type TopicsResponse } from '@/entities/topic';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { breadcrumbJsonLd, buildLocalePath, buildMetadata, JsonLd } from '@/shared/lib';
import { TopicsView } from '@/views/topics';

type TopicsPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export async function generateMetadata({ params }: TopicsPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'testsViews.topics' });
  return buildMetadata({
    locale,
    path: ROUTES.tests,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default async function TopicsPage({ params }: TopicsPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const [tNav, topicsResult] = await Promise.all([
    getTranslations({ locale, namespace: 'nav' }),
    getTopicsServer({ locale }).catch((): TopicsResponse | undefined => undefined),
  ]);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: tNav('home'), url: buildLocalePath(ROUTES.home, locale) },
          { name: tNav('tests'), url: buildLocalePath(ROUTES.tests, locale) },
        ])}
      />
      <TopicsView initialTopics={topicsResult?.topics} />
    </>
  );
}
