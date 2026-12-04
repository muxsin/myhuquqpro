import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { ResultView } from '@/views/result';

type ResultPageProps = Readonly<{
  params: Promise<{ locale: string; attemptId: string }>;
}>;

export async function generateMetadata({ params }: ResultPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'testsViews.result' });
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    robots: { index: false, follow: false },
  };
}

export default async function ResultPage({ params }: ResultPageProps) {
  const { locale, attemptId } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <ResultView attemptId={attemptId} />;
}
