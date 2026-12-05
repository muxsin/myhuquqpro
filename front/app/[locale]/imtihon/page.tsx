import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { ExamIntroView } from '@/views/exam-intro';

type ExamIntroPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export async function generateMetadata({ params }: ExamIntroPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'testsViews.examIntro' });
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    alternates: {
      canonical: locale === 'uz' ? ROUTES.exam : `/${locale}${ROUTES.exam}`,
      languages: {
        uz: ROUTES.exam,
        ru: `/ru${ROUTES.exam}`,
        en: `/en${ROUTES.exam}`,
      },
    },
  };
}

export default async function ExamIntroPage({ params }: ExamIntroPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <ExamIntroView />;
}
