import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getCheatsheetServer, type CheatsheetResponse } from '@/entities/cheatsheet';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { buildPublicPageMetadata } from '@/shared/lib';
import { CheatsheetView } from '@/views/cheatsheet';

type CheatsheetPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export async function generateMetadata({ params }: CheatsheetPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'cheatsheet' });
  return buildPublicPageMetadata({
    path: ROUTES.cheatsheet,
    locale,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default async function CheatsheetPage({ params }: CheatsheetPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  let initialData: CheatsheetResponse | undefined;
  try {
    initialData = await getCheatsheetServer({ locale });
  } catch {
    initialData = undefined;
  }

  return <CheatsheetView initialData={initialData} />;
}
