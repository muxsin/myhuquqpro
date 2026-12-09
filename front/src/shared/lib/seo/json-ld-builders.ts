import {
  CONTACTS,
  DEFAULT_SITE_URL,
  SITE_DOMAIN_TITLE,
  SITE_LOGO_PATH,
  SITE_LOGO_SIZE,
  SITE_NAME,
} from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import { buildLocalePath } from './build-metadata';

function normalizeSiteUrl(siteUrl: string): string {
  return siteUrl.endsWith('/') ? siteUrl.slice(0, -1) : siteUrl;
}

function resolveAbsoluteUrl(base: string, urlOrPath: string): string {
  if (/^https?:\/\//i.test(urlOrPath)) {
    return urlOrPath;
  }
  const normalizedPath = urlOrPath.startsWith('/') ? urlOrPath : `/${urlOrPath}`;
  return `${base}${normalizedPath}`;
}

export type BreadcrumbItem = Readonly<{
  name: string;
  url: string;
}>;

export function breadcrumbJsonLd(items: readonly BreadcrumbItem[], siteUrl = DEFAULT_SITE_URL) {
  const base = normalizeSiteUrl(siteUrl);
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((entry, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: entry.name,
      item: resolveAbsoluteUrl(base, entry.url),
    })),
  };
}

export type WebsiteJsonLdInput = Readonly<{
  locale: AppLocale;
  description?: string | undefined;
  siteUrl?: string | undefined;
}>;

export function websiteJsonLd({
  locale,
  description,
  siteUrl = DEFAULT_SITE_URL,
}: WebsiteJsonLdInput) {
  const base = normalizeSiteUrl(siteUrl);
  const homeUrl = `${base}${buildLocalePath('/', locale)}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_DOMAIN_TITLE,
    alternateName: SITE_NAME,
    url: homeUrl,
    inLanguage: locale,
    ...(description !== undefined ? { description } : {}),
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${homeUrl}?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export type OrganizationJsonLdInput = Readonly<{
  description?: string | undefined;
  siteUrl?: string | undefined;
}>;

export function organizationJsonLd({
  description,
  siteUrl = DEFAULT_SITE_URL,
}: OrganizationJsonLdInput = {}) {
  const base = normalizeSiteUrl(siteUrl);
  return {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    name: SITE_DOMAIN_TITLE,
    alternateName: SITE_NAME,
    url: base,
    logo: {
      '@type': 'ImageObject',
      url: `${base}${SITE_LOGO_PATH}`,
      width: SITE_LOGO_SIZE,
      height: SITE_LOGO_SIZE,
    },
    ...(description !== undefined ? { description } : {}),
    email: CONTACTS.email,
    telephone: CONTACTS.phoneDisplay,
    sameAs: [CONTACTS.telegramUrl, CONTACTS.instagramUrl],
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: CONTACTS.phoneDisplay,
      email: CONTACTS.email,
      contactType: 'customer support',
      availableLanguage: ['uz', 'ru', 'en'],
    },
  };
}

export type LegalServiceJsonLdInput = Readonly<{
  url: string;
  description: string;
  name?: string | undefined;
  siteUrl?: string | undefined;
}>;

export function legalServiceJsonLd({
  url,
  description,
  name = `${CONTACTS.lawyerName} — ${SITE_DOMAIN_TITLE}`,
  siteUrl = DEFAULT_SITE_URL,
}: LegalServiceJsonLdInput) {
  const base = normalizeSiteUrl(siteUrl);
  return {
    '@context': 'https://schema.org',
    '@type': 'LegalService',
    name,
    description,
    url: resolveAbsoluteUrl(base, url),
    telephone: CONTACTS.phoneDisplay,
    email: CONTACTS.email,
    areaServed: {
      '@type': 'Country',
      name: 'Uzbekistan',
    },
    provider: {
      '@type': 'Person',
      name: CONTACTS.lawyerName,
      url: CONTACTS.telegramUrl,
    },
    isPartOf: {
      '@type': 'WebSite',
      name: SITE_DOMAIN_TITLE,
      url: base,
    },
  };
}

export type WebPageJsonLdInput = Readonly<{
  url: string;
  name: string;
  description: string;
  inLanguage?: AppLocale | undefined;
  dateModified?: string | undefined;
  siteUrl?: string | undefined;
}>;

export function webPageJsonLd({
  url,
  name,
  description,
  inLanguage = 'uz',
  dateModified,
  siteUrl = DEFAULT_SITE_URL,
}: WebPageJsonLdInput) {
  const base = normalizeSiteUrl(siteUrl);
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name,
    description,
    url: resolveAbsoluteUrl(base, url),
    inLanguage,
    ...(dateModified !== undefined ? { dateModified } : {}),
    isPartOf: {
      '@type': 'WebSite',
      name: SITE_DOMAIN_TITLE,
      url: base,
    },
  };
}
