import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { AdminProCodesView } from '@/views/admin-pro-codes';

type AdminProCodesPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function AdminProCodesPage({ params }: AdminProCodesPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminProCodesView />;
}
