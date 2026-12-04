import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { NotebookView } from '@/views/notebook';

type NotebookPageProps = Readonly<{
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tab?: string | string[] | undefined }>;
}>;

export async function generateMetadata({ params }: NotebookPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'testsViews.notebook' });
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    robots: { index: false, follow: false },
    alternates: {
      canonical: locale === 'uz' ? ROUTES.profileMistakes : `/${locale}${ROUTES.profileMistakes}`,
      languages: {
        uz: ROUTES.profileMistakes,
        ru: `/ru${ROUTES.profileMistakes}`,
        en: `/en${ROUTES.profileMistakes}`,
      },
    },
  };
}

export default async function NotebookPage({ params, searchParams }: NotebookPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const resolved = await searchParams;
  const rawTab = Array.isArray(resolved.tab) ? resolved.tab[0] : resolved.tab;
  const initialTab = rawTab === 'saved' ? 'saved' : 'wrong';

  return <NotebookView initialTab={initialTab} />;
}
