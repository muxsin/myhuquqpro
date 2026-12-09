import { hasLocale } from 'next-intl';
import { notFound } from 'next/navigation';
import { ROUTES } from '@/shared/config';
import { redirect, routing } from '@/shared/i18n';

type AdminPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function AdminPage({ params }: AdminPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  redirect({ href: ROUTES.adminUsers, locale });
}
