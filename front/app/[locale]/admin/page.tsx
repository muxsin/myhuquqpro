import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ROUTES } from '@/shared/config';
import { redirect, routing } from '@/shared/i18n';
import { buildMetadata } from '@/shared/lib';

type AdminPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export async function generateMetadata({ params }: AdminPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'admin' });
  return buildMetadata({
    locale,
    path: ROUTES.admin,
    title: t('metaTitle'),
    description: t('metaTitle'),
    noindex: true,
  });
}

export default async function AdminPage({ params }: AdminPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  redirect({ href: ROUTES.adminUsers, locale });
}
