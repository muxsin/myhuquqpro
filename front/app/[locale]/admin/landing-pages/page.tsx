import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { AdminLandingPagesView } from '@/views/admin-landing-pages';

type AdminLandingPagesViewPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function AdminLandingPagesViewPage({
  params,
}: AdminLandingPagesViewPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminLandingPagesView />;
}
