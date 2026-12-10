import type * as NextNavigationModule from 'next/navigation';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as LegalTermEntityModule from '@/entities/legal-term';
import uzMessages from '@/shared/i18n/messages/uz.json';

const { getLegalEnglishServerMock, setRequestLocaleMock, notFoundMock } = vi.hoisted(() => ({
  getLegalEnglishServerMock: vi.fn(),
  setRequestLocaleMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
  getTranslations: async ({ namespace }: { namespace: 'legalEnglish' | 'nav' }) => {
    const bundle =
      namespace === 'legalEnglish'
        ? (uzMessages.legalEnglish as Record<string, unknown>)
        : (uzMessages.nav as Record<string, unknown>);
    return (key: string) => {
      const value = bundle[key];
      return typeof value === 'string' ? value : key;
    };
  },
}));

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return { ...actual, notFound: notFoundMock };
});

vi.mock('@/entities/legal-term', async () => {
  const actual = await vi.importActual<typeof LegalTermEntityModule>('@/entities/legal-term');
  return { ...actual, getLegalEnglishServer: getLegalEnglishServerMock };
});

vi.mock('@/views/legal-english', () => ({
  LegalEnglishView: ({ initialData }: { initialData?: { terms: unknown[] } }) => (
    <div data-testid="legal-english-view" data-count={String(initialData?.terms.length ?? -1)} />
  ),
}));

import LegalEnglishPage, { generateMetadata } from './page';

describe('app/[locale]/(public)/legal-english/page', () => {
  beforeEach(() => {
    getLegalEnglishServerMock.mockReset();
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
  });

  it('builds metadata, rejects invalid locale, and renders with fallback on fetch error', async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ locale: 'uz' }) });
    expect(meta.title).toBe(uzMessages.legalEnglish.metaTitle);
    expect(await generateMetadata({ params: Promise.resolve({ locale: 'de' }) })).toEqual({});

    await expect(LegalEnglishPage({ params: Promise.resolve({ locale: 'de' }) })).rejects.toThrow(
      'NEXT_NOT_FOUND',
    );

    getLegalEnglishServerMock.mockResolvedValue({ terms: [{ id: '1' }], collocations: [] });
    const html = renderToStaticMarkup(
      await LegalEnglishPage({ params: Promise.resolve({ locale: 'uz' }) }),
    );
    expect(html).toContain('data-count="1"');
    expect(html).toContain('BreadcrumbList');

    getLegalEnglishServerMock.mockRejectedValue(new Error('down'));
    const fallbackHtml = renderToStaticMarkup(
      await LegalEnglishPage({ params: Promise.resolve({ locale: 'ru' }) }),
    );
    expect(fallbackHtml).toContain('data-count="-1"');
  });
});
