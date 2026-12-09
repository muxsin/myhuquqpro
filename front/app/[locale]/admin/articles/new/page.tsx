import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { AdminArticleEditView } from '@/views/admin-articles';

type AdminArticleNewPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function AdminArticleNewPage({ params }: AdminArticleNewPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminArticleEditView />;
}
