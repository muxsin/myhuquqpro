import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { AdminUsersView } from '@/views/admin-users';

type AdminUsersPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function AdminUsersPage({ params }: AdminUsersPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminUsersView />;
}
