import type * as NextNavigationModule from 'next/navigation';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ShopEntityModule from '@/entities/shop-item';
import uzMessages from '@/shared/i18n/messages/uz.json';

const { getShopItemsServerMock, setRequestLocaleMock, notFoundMock } = vi.hoisted(() => ({
  getShopItemsServerMock: vi.fn(),
  setRequestLocaleMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
  getTranslations: async ({ namespace }: { namespace: 'shop' | 'nav' }) => {
    const bundle =
      namespace === 'shop'
        ? (uzMessages.shop as Record<string, unknown>)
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

vi.mock('@/entities/shop-item', async () => {
  const actual = await vi.importActual<typeof ShopEntityModule>('@/entities/shop-item');
  return { ...actual, getShopItemsServer: getShopItemsServerMock };
});

vi.mock('@/views/shop', () => ({
  ShopView: ({
    initialData,
    initialCategory,
  }: {
    initialData?: { items: unknown[] };
    initialCategory?: string;
  }) => (
    <div
      data-testid="shop-view"
      data-count={String(initialData?.items.length ?? -1)}
      data-category={initialCategory ?? ''}
    />
  ),
}));

import ShopPage, { generateMetadata } from './page';

describe('app/[locale]/(public)/dokon/page', () => {
  beforeEach(() => {
    getShopItemsServerMock.mockReset();
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
  });

  it('builds metadata, rejects invalid locale, normalizes category filter, and handles fetch errors', async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: 'uz' }),
      searchParams: Promise.resolve({}),
    });
    expect(meta.title).toBe(uzMessages.shop.metaTitle);
    expect(
      await generateMetadata({
        params: Promise.resolve({ locale: 'de' }),
        searchParams: Promise.resolve({}),
      }),
    ).toEqual({});

    await expect(
      ShopPage({
        params: Promise.resolve({ locale: 'de' }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');

    getShopItemsServerMock.mockResolvedValue({ items: [{ id: 's1' }] });
    const html = renderToStaticMarkup(
      await ShopPage({
        params: Promise.resolve({ locale: 'uz' }),
        searchParams: Promise.resolve({ category: 'kitob' }),
      }),
    );
    expect(html).toContain('data-count="1"');
    expect(html).toContain('data-category="kitob"');

    getShopItemsServerMock.mockRejectedValue(new Error('down'));
    const fallbackHtml = renderToStaticMarkup(
      await ShopPage({
        params: Promise.resolve({ locale: 'ru' }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(fallbackHtml).toContain('data-count="-1"');
    expect(fallbackHtml).toContain('data-category="all"');
  });
});
