import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { AdminLecturesView } from '@/views/admin-lectures';

type AdminLecturesPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function AdminLecturesPage({ params }: AdminLecturesPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminLecturesView />;
}
