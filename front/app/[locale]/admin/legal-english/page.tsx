import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { AdminLegalEnglishView } from '@/views/admin-legal-english';

type AdminLegalEnglishViewPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function AdminLegalEnglishViewPage({
  params,
}: AdminLegalEnglishViewPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminLegalEnglishView />;
}
