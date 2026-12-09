import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { AdminVideosView } from '@/views/admin-videos';

type AdminVideosViewPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function AdminVideosViewPage({ params }: AdminVideosViewPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminVideosView />;
}
