import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { buildMetadata } from '@/shared/lib';
import { DuelView } from '@/views/duel';

type DuelPageProps = Readonly<{
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ legacy?: string | string[] | undefined }>;
}>;

export async function generateMetadata({ params }: DuelPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'duel' });
  return buildMetadata({
    locale,
    path: ROUTES.duel,
    title: t('metaTitle'),
    description: t('metaDescription'),
    noindex: true,
  });
}

export default async function DuelPage({ params, searchParams }: DuelPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const resolvedSearchParams = await searchParams;
  const rawLegacy = resolvedSearchParams.legacy;
  const legacyValue = Array.isArray(rawLegacy) ? rawLegacy[0] : rawLegacy;

  return <DuelView isLegacy={legacyValue === '1'} />;
}
