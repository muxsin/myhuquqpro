import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { PasswordResetView } from '@/views/password-reset';

type PasswordResetPageProps = Readonly<{
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string | string[] | undefined }>;
}>;

export async function generateMetadata({ params }: PasswordResetPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'authViews.passwordReset' });
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    robots: { index: false, follow: false },
    alternates: {
      canonical: locale === 'uz' ? ROUTES.passwordReset : `/${locale}${ROUTES.passwordReset}`,
      languages: {
        uz: ROUTES.passwordReset,
        ru: `/ru${ROUTES.passwordReset}`,
        en: `/en${ROUTES.passwordReset}`,
      },
    },
  };
}

export default async function PasswordResetPage({ params, searchParams }: PasswordResetPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const resolvedSearchParams = await searchParams;
  const rawToken = resolvedSearchParams.token;
  const token =
    typeof rawToken === 'string'
      ? rawToken.trim()
      : Array.isArray(rawToken)
        ? (rawToken[0]?.trim() ?? undefined)
        : undefined;

  return <PasswordResetView token={token} />;
}
