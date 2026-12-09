import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { breadcrumbJsonLd, buildLocalePath, buildMetadata, JsonLd } from '@/shared/lib';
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
  return buildMetadata({
    locale,
    path: ROUTES.exam,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default async function ExamIntroPage({ params }: ExamIntroPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const [t, tNav] = await Promise.all([
    getTranslations({ locale, namespace: 'testsViews.examIntro' }),
    getTranslations({ locale, namespace: 'nav' }),
  ]);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: tNav('home'), url: buildLocalePath(ROUTES.home, locale) },
          { name: t('title'), url: buildLocalePath(ROUTES.exam, locale) },
        ])}
      />
      <ExamIntroView />
    </>
  );
}
