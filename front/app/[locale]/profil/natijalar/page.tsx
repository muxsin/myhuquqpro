import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { buildMetadata } from '@/shared/lib';
import { ResultsHistoryView } from '@/views/results-history';

type ResultsHistoryPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export async function generateMetadata({ params }: ResultsHistoryPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'testsViews.resultsHistory' });
  return buildMetadata({
    locale,
    path: ROUTES.profileResults,
    title: t('metaTitle'),
    description: t('metaDescription'),
    noindex: true,
  });
}

export default async function ResultsHistoryPage({ params }: ResultsHistoryPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <ResultsHistoryView />;
}
