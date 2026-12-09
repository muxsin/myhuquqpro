import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { AdminLawsView } from '@/views/admin-laws';

type AdminLawsViewPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function AdminLawsViewPage({ params }: AdminLawsViewPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminLawsView />;
}
