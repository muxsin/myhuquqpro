import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { verifyCertificateServer } from '@/entities/certificate';
import { ApiError } from '@/shared/api';
import { routing } from '@/shared/i18n';
import { CertificateVerifyView, type CertificateVerifyResult } from '@/views/certificate-verify';

export const dynamic = 'force-dynamic';

type CertificateVerifyPageProps = Readonly<{
  params: Promise<{ locale: string; code: string }>;
}>;

export async function generateMetadata({ params }: CertificateVerifyPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'certificateViews.verify' });
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    robots: { index: false, follow: false },
  };
}

export default async function CertificateVerifyPage({ params }: CertificateVerifyPageProps) {
  const { locale, code } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const decodedCode = decodeURIComponent(code).trim().toUpperCase();
  const requestHeaders = await headers();
  const forwardedFor =
    requestHeaders.get('x-forwarded-for') ?? requestHeaders.get('x-real-ip') ?? undefined;

  let result: CertificateVerifyResult;
  try {
    const certificate = await verifyCertificateServer(decodedCode, {
      locale,
      clientIp: forwardedFor,
    });
    result = { status: 'valid', certificate };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 404) {
        result = { status: 'not_found', code: decodedCode };
      } else if (error.status === 422) {
        result = { status: 'invalid_code', code: decodedCode };
      } else if (error.status === 429) {
        result = { status: 'rate_limited', code: decodedCode };
      } else {
        result = { status: 'error', code: decodedCode };
      }
    } else {
      result = { status: 'error', code: decodedCode };
    }
  }

  return <CertificateVerifyView result={result} />;
}
