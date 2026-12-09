import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ROUTES } from '@/shared/config/routes';
import { routing } from '@/shared/i18n/routing';
import { buildMetadata } from '@/shared/lib/seo/build-metadata';
import { DevPage } from '@/views/dev';

type DevRoutePageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export async function generateMetadata({ params }: DevRoutePageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'dev' });
  return buildMetadata({
    locale,
    path: ROUTES.dev,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default async function DevRoutePage({ params }: DevRoutePageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  return <DevPage />;
}
