import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  CONTACTS,
  isLandingSlug,
  LANDING_SLUGS,
  SITE_DOMAIN_TITLE,
  SITE_LOGO_SIZE,
} from '@/shared/config';
import {
  breadcrumbJsonLd,
  buildLocalePath,
  buildMetadata,
  buildPublicPageMetadata,
  JsonLd,
  legalServiceJsonLd,
  organizationJsonLd,
  serializeJsonLd,
  webPageJsonLd,
  websiteJsonLd,
} from './index';

describe('shared/lib/seo', () => {
  it('builds localized paths with unprefixed uz', () => {
    expect(buildLocalePath('/', 'uz')).toBe('/');
    expect(buildLocalePath('/', 'ru')).toBe('/ru');
    expect(buildLocalePath('/', 'en')).toBe('/en');
    expect(buildLocalePath('video', 'uz')).toBe('/video');
    expect(buildLocalePath('/video', 'ru')).toBe('/ru/video');
    expect(buildLocalePath('/video', 'en')).toBe('/en/video');
  });

  it('builds Metadata with absolute canonical, hreflangs, OpenGraph, and Twitter', () => {
    const metadata = buildPublicPageMetadata({
      path: '/video',
      locale: 'ru',
      title: 'Видеоуроки — MyHuquqPro',
      description: 'Разборы по темам права.',
    });

    expect(metadata.title).toBe('Видеоуроки — MyHuquqPro');
    expect(metadata.description).toBe('Разборы по темам права.');
    expect(metadata.metadataBase?.toString()).toBe('https://myhuquqpro.uz/');
    expect(metadata.robots).toEqual({ index: true, follow: true });
    expect(metadata.alternates).toEqual({
      canonical: 'https://myhuquqpro.uz/ru/video',
      languages: {
        uz: 'https://myhuquqpro.uz/video',
        ru: 'https://myhuquqpro.uz/ru/video',
        en: 'https://myhuquqpro.uz/en/video',
        'x-default': 'https://myhuquqpro.uz/video',
      },
    });
    expect(metadata.openGraph).toMatchObject({
      type: 'website',
      title: 'Видеоуроки — MyHuquqPro',
      description: 'Разборы по темам права.',
      url: 'https://myhuquqpro.uz/ru/video',
      siteName: SITE_DOMAIN_TITLE,
      locale: 'ru_RU',
      images: [
        {
          url: 'https://myhuquqpro.uz/logo.png',
          width: SITE_LOGO_SIZE,
          height: SITE_LOGO_SIZE,
          alt: SITE_DOMAIN_TITLE,
        },
      ],
    });
    expect(metadata.twitter).toEqual({
      card: 'summary',
      title: 'Видеоуроки — MyHuquqPro',
      description: 'Разборы по темам права.',
      images: ['https://myhuquqpro.uz/logo.png'],
    });
  });

  it('appends domain title suffix only when title does not mention MyHuquqPro', () => {
    const withoutBrand = buildMetadata({
      locale: 'uz',
      path: '/testlar',
      title: 'Testlar',
      description: 'Huquq fanidan mavzu testlari.',
    });
    expect(withoutBrand.title).toBe(`Testlar — ${SITE_DOMAIN_TITLE}`);

    const withBrand = buildMetadata({
      locale: 'en',
      path: '/',
      title: 'myhuquqpro Law Platform',
      description: 'Law prep platform.',
    });
    expect(withBrand.title).toBe('myhuquqpro Law Platform');
  });

  it('handles root .html landing pages with uz-only languages and no locale prefix', () => {
    const metadata = buildMetadata({
      locale: 'uz',
      path: '/huquq-milliy-sertifikat.html',
      title: 'Huquq milliy sertifikat',
      description: 'Milliy sertifikatga tayyorgarlik.',
      languages: ['uz'],
    });

    expect(metadata.alternates).toEqual({
      canonical: 'https://myhuquqpro.uz/huquq-milliy-sertifikat.html',
      languages: {
        uz: 'https://myhuquqpro.uz/huquq-milliy-sertifikat.html',
        'x-default': 'https://myhuquqpro.uz/huquq-milliy-sertifikat.html',
      },
    });
    expect(metadata.openGraph).toMatchObject({
      url: 'https://myhuquqpro.uz/huquq-milliy-sertifikat.html',
      locale: 'uz_UZ',
    });
  });

  it('sets noindex robots and omits alternates.languages when noindex is true', () => {
    const metadata = buildMetadata({
      locale: 'en',
      path: '/profil',
      title: 'Profile',
      description: 'User profile page.',
      noindex: true,
    });

    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates).toEqual({
      canonical: 'https://myhuquqpro.uz/en/profil',
    });
  });

  it('supports article OpenGraph fields, keywords, and other meta tags', () => {
    const metadata = buildMetadata({
      locale: 'uz',
      path: '/maqolalar/konstitutsiya',
      title: 'Konstitutsiya asoslari',
      description: 'Qisqa tavsif.',
      type: 'article',
      keywords: ['konstitutsiya', 'huquq'],
      other: { citation_title: 'Konstitutsiya asoslari' },
      openGraphArticle: {
        publishedTime: '2026-02-15T10:00:00.000Z',
        modifiedTime: '2026-02-16T10:00:00.000Z',
        authors: ['Nodirbek Jalilov'],
      },
    });

    expect(metadata.keywords).toEqual(['konstitutsiya', 'huquq']);
    expect(metadata.other).toEqual({ citation_title: 'Konstitutsiya asoslari' });
    expect(metadata.openGraph).toMatchObject({
      type: 'article',
      publishedTime: '2026-02-15T10:00:00.000Z',
      modifiedTime: '2026-02-16T10:00:00.000Z',
      authors: ['Nodirbek Jalilov'],
    });
  });

  it('builds schema.org JSON-LD payloads for breadcrumb, website, organization, legalService, and webPage', () => {
    const breadcrumb = breadcrumbJsonLd([
      { name: 'Bosh sahifa', url: '/' },
      { name: 'Video', url: 'https://myhuquqpro.uz/video' },
    ]);
    expect(breadcrumb).toEqual({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Bosh sahifa', item: 'https://myhuquqpro.uz/' },
        { '@type': 'ListItem', position: 2, name: 'Video', item: 'https://myhuquqpro.uz/video' },
      ],
    });

    const website = websiteJsonLd({ locale: 'ru' });
    expect(website).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      url: 'https://myhuquqpro.uz/ru',
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: 'https://myhuquqpro.uz/ru?q={search_term_string}',
        },
      },
    });

    const org = organizationJsonLd();
    expect(org).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'EducationalOrganization',
      email: CONTACTS.email,
      telephone: CONTACTS.phoneDisplay,
      sameAs: [CONTACTS.telegramUrl, CONTACTS.instagramUrl],
    });

    const legalService = legalServiceJsonLd({
      url: '/maslahat',
      description: 'Yuridik maslahat',
    });
    expect(legalService).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'LegalService',
      url: 'https://myhuquqpro.uz/maslahat',
      provider: { '@type': 'Person', name: CONTACTS.lawyerName },
    });

    const webPage = webPageJsonLd({
      url: '/huquq-milliy-sertifikat.html',
      name: 'Milliy sertifikat',
      description: 'Tayyorgarlik',
    });
    expect(webPage).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      url: 'https://myhuquqpro.uz/huquq-milliy-sertifikat.html',
      inLanguage: 'uz',
    });
  });

  it('validates landing slugs', () => {
    expect(LANDING_SLUGS).toHaveLength(6);
    expect(isLandingSlug('huquq-milliy-sertifikat')).toBe(true);
    expect(isLandingSlug('unknown-slug')).toBe(false);
  });

  it('escapes < characters in JSON-LD serialization', () => {
    const output = serializeJsonLd({ title: '<script>alert(1)</script>' });
    expect(output).not.toContain('<');
    expect(output).toContain('\\u003cscript>');
  });

  it('renders JsonLd script tag with escaped payload', () => {
    const { container } = render(
      <JsonLd data={{ '@type': 'FAQPage', title: '<img src=x onerror=alert(1)>' }} />,
    );
    const script = container.querySelector('script[type="application/ld+json"]');
    expect(script).not.toBeNull();
    expect(script?.textContent).toContain('FAQPage');
    expect(script?.textContent).toContain('\\u003cimg');
    expect(script?.textContent).not.toContain('<');
  });
});
