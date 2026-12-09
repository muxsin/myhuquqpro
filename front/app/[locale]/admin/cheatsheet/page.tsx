import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { AdminCheatsheetView } from '@/views/admin-cheatsheet';

type AdminCheatsheetViewPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function AdminCheatsheetViewPage({ params }: AdminCheatsheetViewPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminCheatsheetView />;
}
