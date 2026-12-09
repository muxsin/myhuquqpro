import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { AdminArticlesView } from '@/views/admin-articles';

type AdminArticlesPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function AdminArticlesPage({ params }: AdminArticlesPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminArticlesView />;
}
