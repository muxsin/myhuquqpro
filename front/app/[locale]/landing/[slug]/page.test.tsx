import type * as NextNavigationModule from 'next/navigation';
import type * as ReactModule from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as SiteEntityModule from '@/entities/site';
import { ApiError } from '@/shared/api';
import { CONTACTS, LANDING_SLUGS } from '@/shared/config';
import uzMessages from '@/shared/i18n/messages/uz.json';

const { setRequestLocaleMock, notFoundMock, getLandingPageServerMock } = vi.hoisted(() => ({
  setRequestLocaleMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  getLandingPageServerMock: vi.fn(),
}));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactModule>();
  return {
    ...actual,
    cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
  };
});

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
  getTranslations: async ({ namespace }: { namespace: 'landing' | 'nav' }) => {
    const bundle = uzMessages[namespace] as Record<string, unknown>;
    return (key: string) => {
      const parts = key.split('.');
      let cur: unknown = bundle;
      for (const part of parts) {
        if (cur && typeof cur === 'object') {
          cur = (cur as Record<string, unknown>)[part];
        } else {
          cur = undefined;
        }
      }
      return typeof cur === 'string' ? cur : key;
    };
  },
}));

vi.mock('next/navigation', async (importOriginal) => {
  const actual = await importOriginal<typeof NextNavigationModule>();
  return {
    ...actual,
    notFound: notFoundMock,
  };
});

vi.mock('@/entities/site', async (importOriginal) => {
  const actual = await importOriginal<typeof SiteEntityModule>();
  return {
    ...actual,
    getLandingPageServer: getLandingPageServerMock,
  };
});

vi.mock('@/views/landing', () => ({
  LandingView: ({ slug, initialLanding }: { slug: string; initialLanding?: unknown }) => (
    <div
      data-testid="landing-view"
      data-slug={slug}
      data-has-initial={String(Boolean(initialLanding))}
    />
  ),
}));

import LandingRoutePage, { generateMetadata, generateStaticParams } from './page';

const sampleLanding = {
  item: {
    slug: 'huquq-milliy-sertifikat' as const,
    title: { uz: 'Huquq milliy sertifikat — MyHuquqPro' },
    description: { uz: 'A'.repeat(180) },
    keywords: { uz: 'huquq, milliy sertifikat, test' },
    pill: { uz: 'Milliy sertifikat' },
    h1: { uz: 'Huquq fanidan milliy sertifikat' },
    lead: { uz: '45 ta savol va 90 daqiqalik sinov.' },
    blocks: [{ heading: { uz: 'Tuzilish' }, body: { uz: 'Matn' } }],
    updatedAt: '2026-12-09T10:00:00.000Z',
  },
};

describe('app/[locale]/landing/[slug]/page', () => {
  beforeEach(() => {
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
    getLandingPageServerMock.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('generates static params for all 6 uz landing slugs', () => {
    const params = generateStaticParams();
    expect(params).toHaveLength(6);
    expect(params).toEqual(LANDING_SLUGS.map((slug) => ({ locale: 'uz', slug })));
  });

  it('rejects non-uz locales and unknown slugs via notFound', async () => {
    await expect(
      LandingRoutePage({
        params: Promise.resolve({ locale: 'ru', slug: 'huquq-milliy-sertifikat' }),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');

    await expect(
      LandingRoutePage({
        params: Promise.resolve({ locale: 'uz', slug: 'unknown-landing' }),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');

    expect(
      await generateMetadata({
        params: Promise.resolve({ locale: 'en', slug: 'huquq-milliy-sertifikat' }),
      }),
    ).toEqual({});
    expect(
      await generateMetadata({
        params: Promise.resolve({ locale: 'uz', slug: 'unknown-landing' }),
      }),
    ).toEqual({});
    expect(getLandingPageServerMock).not.toHaveBeenCalled();
  });

  it('builds root .html canonical, uz-only hreflangs, clipped description, and keywords', async () => {
    getLandingPageServerMock.mockResolvedValueOnce(sampleLanding);

    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: 'uz', slug: 'huquq-milliy-sertifikat' }),
    });

    expect(metadata.title).toBe('Huquq milliy sertifikat — MyHuquqPro');
    expect(metadata.description?.length).toBeLessThanOrEqual(160);
    expect(metadata.keywords).toEqual(['huquq', 'milliy sertifikat', 'test']);
    expect(metadata.alternates).toEqual({
      canonical: 'https://myhuquqpro.uz/huquq-milliy-sertifikat.html',
      languages: {
        uz: 'https://myhuquqpro.uz/huquq-milliy-sertifikat.html',
        'x-default': 'https://myhuquqpro.uz/huquq-milliy-sertifikat.html',
      },
    });
    expect(metadata.openGraph).toMatchObject({
      type: 'article',
      url: 'https://myhuquqpro.uz/huquq-milliy-sertifikat.html',
      locale: 'uz_UZ',
    });
  });

  it('renders WebPage + BreadcrumbList JSON-LD for standard landing pages', async () => {
    getLandingPageServerMock.mockResolvedValueOnce(sampleLanding);

    const el = await LandingRoutePage({
      params: Promise.resolve({ locale: 'uz', slug: 'huquq-milliy-sertifikat' }),
    });
    const html = renderToStaticMarkup(el);

    expect(setRequestLocaleMock).toHaveBeenCalledWith('uz');
    expect(html).toContain('WebPage');
    expect(html).toContain('BreadcrumbList');
    expect(html).toContain('data-testid="landing-view"');
    expect(html).toContain('data-has-initial="true"');
  });

  it('renders LegalService + BreadcrumbList JSON-LD for advokat-va-yuridik-maslahat', async () => {
    getLandingPageServerMock.mockResolvedValueOnce({
      item: {
        ...sampleLanding.item,
        slug: 'advokat-va-yuridik-maslahat',
        description: { uz: 'Yuridik maslahat va advokat xizmatlari.' },
      },
    });

    const el = await LandingRoutePage({
      params: Promise.resolve({ locale: 'uz', slug: 'advokat-va-yuridik-maslahat' }),
    });
    const html = renderToStaticMarkup(el);

    expect(html).toContain('LegalService');
    expect(html).toContain('BreadcrumbList');
    expect(html).toContain(CONTACTS.lawyerName);
  });

  it('calls notFound when backend returns 404', async () => {
    getLandingPageServerMock.mockRejectedValueOnce(
      new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Not found' }),
    );

    await expect(
      LandingRoutePage({
        params: Promise.resolve({ locale: 'uz', slug: 'huquq-milliy-sertifikat' }),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
  });
});
