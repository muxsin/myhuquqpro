import type { Metadata } from 'next';
import { DEFAULT_SITE_URL, SITE_NAME } from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';

const OG_LOCALE_MAP: Readonly<Record<AppLocale, string>> = {
  uz: 'uz_UZ',
  ru: 'ru_RU',
  en: 'en_US',
};

export function buildLocalePath(path: string, locale: AppLocale): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (locale === 'uz') {
    return normalizedPath;
  }
  return normalizedPath === '/' ? `/${locale}` : `/${locale}${normalizedPath}`;
}

export type BuildPublicPageMetadataInput = Readonly<{
  path: string;
  locale: AppLocale;
  title: string;
  description: string;
  siteUrl?: string | undefined;
}>;

export function buildPublicPageMetadata({
  path,
  locale,
  title,
  description,
  siteUrl = DEFAULT_SITE_URL,
}: BuildPublicPageMetadataInput): Metadata {
  const normalizedBase = siteUrl.endsWith('/') ? siteUrl.slice(0, -1) : siteUrl;
  const uzPath = buildLocalePath(path, 'uz');
  const ruPath = buildLocalePath(path, 'ru');
  const enPath = buildLocalePath(path, 'en');
  const canonicalPath = buildLocalePath(path, locale);

  return {
    metadataBase: new URL(normalizedBase),
    title,
    description,
    alternates: {
      canonical: canonicalPath,
      languages: {
        uz: uzPath,
        ru: ruPath,
        en: enPath,
        'x-default': uzPath,
      },
    },
    openGraph: {
      type: 'website',
      title,
      description,
      url: canonicalPath,
      siteName: SITE_NAME,
      locale: OG_LOCALE_MAP[locale],
      images: ['/logo.png'],
    },
    twitter: {
      card: 'summary',
      title,
      description,
      images: ['/logo.png'],
    },
  };
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
