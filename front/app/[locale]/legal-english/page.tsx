import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getLegalEnglishServer, type LegalEnglishResponse } from '@/entities/legal-term';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { buildPublicPageMetadata } from '@/shared/lib';
import { LegalEnglishView } from '@/views/legal-english';

type LegalEnglishPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export async function generateMetadata({ params }: LegalEnglishPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'legalEnglish' });
  return buildPublicPageMetadata({
    path: ROUTES.legalEnglish,
    locale,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default async function LegalEnglishPage({ params }: LegalEnglishPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  let initialData: LegalEnglishResponse | undefined;
  try {
    initialData = await getLegalEnglishServer({ locale });
  } catch {
    initialData = undefined;
  }

  return <LegalEnglishView initialData={initialData} />;
}
