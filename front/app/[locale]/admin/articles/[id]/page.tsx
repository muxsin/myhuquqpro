import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { AdminArticleEditView } from '@/views/admin-articles';

type AdminArticleEditPageProps = Readonly<{
  params: Promise<{ locale: string; id: string }>;
}>;

export default async function AdminArticleEditPage({ params }: AdminArticleEditPageProps) {
  const { locale, id } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminArticleEditView articleId={id} />;
}
