import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { buildMetadata } from '@/shared/lib';
import { LoginView } from '@/views/login';

type LoginPageProps = Readonly<{
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string | string[] | undefined }>;
}>;

export async function generateMetadata({ params }: LoginPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'authViews.login' });
  return buildMetadata({
    locale,
    path: ROUTES.login,
    title: t('metaTitle'),
    description: t('metaDescription'),
    noindex: true,
  });
}

export default async function LoginPage({ params, searchParams }: LoginPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const resolvedSearchParams = await searchParams;
  const rawNext = resolvedSearchParams.next;
  const next =
    typeof rawNext === 'string' ? rawNext : Array.isArray(rawNext) ? rawNext[0] : undefined;

  return <LoginView nonce={nonce} next={next} />;
}
