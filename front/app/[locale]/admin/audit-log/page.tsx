import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { AdminAuditLogView } from '@/views/admin-audit-log';

type AdminAuditLogPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function AdminAuditLogPage({ params }: AdminAuditLogPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminAuditLogView />;
}
