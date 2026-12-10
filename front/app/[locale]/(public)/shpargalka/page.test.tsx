import type * as NextNavigationModule from 'next/navigation';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as CheatsheetEntityModule from '@/entities/cheatsheet';
import uzMessages from '@/shared/i18n/messages/uz.json';

const { getCheatsheetServerMock, setRequestLocaleMock, notFoundMock } = vi.hoisted(() => ({
  getCheatsheetServerMock: vi.fn(),
  setRequestLocaleMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
  getTranslations: async ({ namespace }: { namespace: 'cheatsheet' | 'nav' }) => {
    const bundle =
      namespace === 'cheatsheet'
        ? (uzMessages.cheatsheet as Record<string, unknown>)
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

vi.mock('@/entities/cheatsheet', async () => {
  const actual = await vi.importActual<typeof CheatsheetEntityModule>('@/entities/cheatsheet');
  return { ...actual, getCheatsheetServer: getCheatsheetServerMock };
});

vi.mock('@/views/cheatsheet', () => ({
  CheatsheetView: ({ initialData }: { initialData?: { items: unknown[] } }) => (
    <div data-testid="cheatsheet-view" data-count={String(initialData?.items.length ?? -1)} />
  ),
}));

import CheatsheetPage, { generateMetadata } from './page';

describe('app/[locale]/(public)/shpargalka/page', () => {
  beforeEach(() => {
    getCheatsheetServerMock.mockReset();
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
  });

  it('builds metadata, rejects invalid locale, and renders with fallback on fetch error', async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ locale: 'uz' }) });
    expect(meta.title).toBe(uzMessages.cheatsheet.metaTitle);
    expect(await generateMetadata({ params: Promise.resolve({ locale: 'de' }) })).toEqual({});

    await expect(CheatsheetPage({ params: Promise.resolve({ locale: 'de' }) })).rejects.toThrow(
      'NEXT_NOT_FOUND',
    );

    getCheatsheetServerMock.mockResolvedValue({ items: [{ id: '1' }] });
    const html = renderToStaticMarkup(
      await CheatsheetPage({ params: Promise.resolve({ locale: 'uz' }) }),
    );
    expect(html).toContain('data-count="1"');
    expect(html).toContain('BreadcrumbList');

    getCheatsheetServerMock.mockRejectedValue(new Error('down'));
    const fallbackHtml = renderToStaticMarkup(
      await CheatsheetPage({ params: Promise.resolve({ locale: 'en' }) }),
    );
    expect(fallbackHtml).toContain('data-count="-1"');
  });
});
