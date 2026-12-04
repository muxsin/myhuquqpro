import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { QuizView } from '@/views/quiz';

type QuizPageProps = Readonly<{
  params: Promise<{ locale: string; attemptId: string }>;
}>;

export async function generateMetadata({ params }: QuizPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'testsViews.quiz' });
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    robots: { index: false, follow: false },
  };
}

export default async function QuizPage({ params }: QuizPageProps) {
  const { locale, attemptId } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <QuizView attemptId={attemptId} />;
}
