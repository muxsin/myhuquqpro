import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { buildLocalePath, buildPublicPageMetadata, JsonLd, serializeJsonLd } from './index';

describe('shared/lib/seo', () => {
  it('builds localized paths with unprefixed uz', () => {
    expect(buildLocalePath('/', 'uz')).toBe('/');
    expect(buildLocalePath('/', 'ru')).toBe('/ru');
    expect(buildLocalePath('/', 'en')).toBe('/en');
    expect(buildLocalePath('video', 'uz')).toBe('/video');
    expect(buildLocalePath('/video', 'ru')).toBe('/ru/video');
    expect(buildLocalePath('/video', 'en')).toBe('/en/video');
  });

  it('builds Metadata with canonical, hreflangs, OpenGraph, and Twitter', () => {
    const metadata = buildPublicPageMetadata({
      path: '/video',
      locale: 'ru',
      title: 'Видеоуроки — MyHuquqPro',
      description: 'Разборы по темам права.',
    });

    expect(metadata.title).toBe('Видеоуроки — MyHuquqPro');
    expect(metadata.description).toBe('Разборы по темам права.');
    expect(metadata.metadataBase?.toString()).toBe('https://myhuquqpro.uz/');
    expect(metadata.alternates).toEqual({
      canonical: '/ru/video',
      languages: {
        uz: '/video',
        ru: '/ru/video',
        en: '/en/video',
        'x-default': '/video',
      },
    });
    expect(metadata.openGraph).toMatchObject({
      type: 'website',
      title: 'Видеоуроки — MyHuquqPro',
      description: 'Разборы по темам права.',
      url: '/ru/video',
      siteName: 'MyHuquqPro',
      locale: 'ru_RU',
      images: ['/logo.png'],
    });
    expect(metadata.twitter).toEqual({
      card: 'summary',
      title: 'Видеоуроки — MyHuquqPro',
      description: 'Разборы по темам права.',
      images: ['/logo.png'],
    });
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
