import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { buildMetadata } from '@/shared/lib';
import { AdminAuditLogView } from '@/views/admin-audit-log';

type AdminAuditLogPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export async function generateMetadata({ params }: AdminAuditLogPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'admin' });
  return buildMetadata({
    locale,
    path: ROUTES.adminAuditLog,
    title: t('metaTitle'),
    description: t('metaTitle'),
    noindex: true,
  });
}

export default async function AdminAuditLogPage({ params }: AdminAuditLogPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminAuditLogView />;
}
