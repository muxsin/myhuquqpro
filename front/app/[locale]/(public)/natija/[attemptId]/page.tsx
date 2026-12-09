import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { buildMetadata } from '@/shared/lib';
import { ResultView } from '@/views/result';

type ResultPageProps = Readonly<{
  params: Promise<{ locale: string; attemptId: string }>;
}>;

export async function generateMetadata({ params }: ResultPageProps): Promise<Metadata> {
  const { locale, attemptId } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'testsViews.result' });
  return buildMetadata({
    locale,
    path: ROUTES.result(attemptId),
    title: t('metaTitle'),
    description: t('metaDescription'),
    noindex: true,
  });
}

export default async function ResultPage({ params }: ResultPageProps) {
  const { locale, attemptId } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <ResultView attemptId={attemptId} />;
}
