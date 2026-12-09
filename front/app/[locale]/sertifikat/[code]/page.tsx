import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { verifyCertificateServer } from '@/entities/certificate';
import { ApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { buildMetadata, isSafeRouteSegment } from '@/shared/lib';
import { CertificateVerifyView, type CertificateVerifyResult } from '@/views/certificate-verify';

export const dynamic = 'force-dynamic';

type CertificateVerifyPageProps = Readonly<{
  params: Promise<{ locale: string; code: string }>;
}>;

export async function generateMetadata({ params }: CertificateVerifyPageProps): Promise<Metadata> {
  const { locale, code } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'certificateViews.verify' });
  return buildMetadata({
    locale,
    path: ROUTES.certificate(code),
    title: t('metaTitle'),
    description: t('metaDescription'),
    noindex: true,
  });
}

export default async function CertificateVerifyPage({ params }: CertificateVerifyPageProps) {
  const { locale, code } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const normalizedCode = code.trim().toUpperCase();
  if (!isSafeRouteSegment(normalizedCode)) {
    return <CertificateVerifyView result={{ status: 'invalid_code', code: normalizedCode }} />;
  }

  const requestHeaders = await headers();
  const forwardedFor =
    requestHeaders.get('x-forwarded-for') ?? requestHeaders.get('x-real-ip') ?? undefined;

  let result: CertificateVerifyResult;
  try {
    const certificate = await verifyCertificateServer(normalizedCode, {
      locale,
      clientIp: forwardedFor,
    });
    result = { status: 'valid', certificate };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 404) {
        result = { status: 'not_found', code: normalizedCode };
      } else if (error.status === 422) {
        result = { status: 'invalid_code', code: normalizedCode };
      } else if (error.status === 429) {
        result = { status: 'rate_limited', code: normalizedCode };
      } else {
        result = { status: 'error', code: normalizedCode };
      }
    } else {
      result = { status: 'error', code: normalizedCode };
    }
  }

  return <CertificateVerifyView result={result} />;
}
