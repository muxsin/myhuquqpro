import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { AdminTopicsView } from '@/views/admin-topics';

type AdminTopicsPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function AdminTopicsPage({ params }: AdminTopicsPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminTopicsView />;
}
