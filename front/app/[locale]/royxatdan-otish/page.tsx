import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { RegisterView } from '@/views/register';

type RegisterPageProps = Readonly<{
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string | string[] | undefined }>;
}>;

export async function generateMetadata({ params }: RegisterPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'authViews.register' });
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    robots: { index: false, follow: false },
    alternates: {
      canonical: locale === 'uz' ? ROUTES.register : `/${locale}${ROUTES.register}`,
      languages: {
        uz: ROUTES.register,
        ru: `/ru${ROUTES.register}`,
        en: `/en${ROUTES.register}`,
      },
    },
  };
}

export default async function RegisterPage({ params, searchParams }: RegisterPageProps) {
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

  return <RegisterView nonce={nonce} next={next} />;
}
