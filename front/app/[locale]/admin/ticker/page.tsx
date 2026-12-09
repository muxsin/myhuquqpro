import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { AdminTickerView } from '@/views/admin-ticker';

type AdminTickerViewPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function AdminTickerViewPage({ params }: AdminTickerViewPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminTickerView />;
}
