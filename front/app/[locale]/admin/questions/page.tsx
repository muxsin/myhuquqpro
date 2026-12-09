import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { AdminQuestionsView } from '@/views/admin-questions';

type AdminQuestionsPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function AdminQuestionsPage({ params }: AdminQuestionsPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminQuestionsView />;
}
