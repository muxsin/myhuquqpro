import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAuthRefreshState } from '@/shared/api';
import { SHOP_CACHE_TAG, SHOP_REVALIDATE_SECONDS } from '@/shared/config';
import ruMessages from '@/shared/i18n/messages/ru.json';
import uzMessages from '@/shared/i18n/messages/uz.json';
import {
  filterShopItems,
  getShopItems,
  getShopItemsServer,
  normalizeShopFilter,
  SHOP_FILTER_CHIPS,
  ShopItemCard,
  shopKeys,
  ShopResponseSchema,
  useShopItems,
  type ShopItem,
} from './index';

const sampleItems: readonly ShopItem[] = [
  {
    id: 'sp1',
    category: 'Test bazasi',
    title: { uz: 'Milliy Sertifikat 800+ savollar bazasi', ru: 'База тестов 800+' },
    description: { uz: 'PDF va DOCX formatda savollar', ru: 'Вопросы в PDF и DOCX' },
    priceUzs: 49_000,
    position: 1,
  },
  {
    id: 'sp2',
    category: 'Kitob',
    title: { uz: 'Konstitutsiya konspekti' },
    description: { uz: 'Qisqa konspekt' },
    priceUzs: 35_000,
    position: 2,
  },
  {
    id: 'sp3',
    category: 'Hujjat',
    title: { uz: 'Mehnat hujjatlari' },
    description: { uz: '25 ta namuna' },
    priceUzs: 39_000,
    position: 3,
  },
  {
    id: 'sp14',
    category: 'Xizmat',
    title: { uz: 'Maqola yozish' },
    description: { uz: 'Google indekslash' },
    priceUzs: 149_000,
    position: 14,
  },
  {
    id: 'sp15',
    category: 'Audio',
    title: { uz: 'Audio kodekslar' },
    description: { uz: 'MP3 formatda' },
    priceUzs: 89_000,
    position: 15,
  },
];

describe('entities/shop-item', () => {
  beforeEach(() => {
    resetAuthRefreshState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env['API_INTERNAL_URL'];
  });

  it('validates ShopResponseSchema and rejects malformed payloads', () => {
    expect(ShopResponseSchema.parse({ items: sampleItems })).toEqual({ items: sampleItems });
    expect(() =>
      ShopResponseSchema.parse({ items: [{ ...sampleItems[0], category: 'Unknown' }] }),
    ).toThrow();
    expect(() =>
      ShopResponseSchema.parse({ items: [{ ...sampleItems[0], priceUzs: -100 }] }),
    ).toThrow();
  });

  it('normalizes filters and shows Xizmat/Audio only under all', () => {
    expect(SHOP_FILTER_CHIPS.map((c) => c.slug)).toEqual(['all', 'test-bazasi', 'kitob', 'hujjat']);
    expect(normalizeShopFilter(undefined)).toBe('all');
    expect(normalizeShopFilter('unknown')).toBe('all');
    expect(normalizeShopFilter(['kitob'])).toBe('kitob');

    expect(filterShopItems(sampleItems, 'all')).toHaveLength(5);
    expect(filterShopItems(sampleItems, 'test-bazasi').map((i) => i.id)).toEqual(['sp1']);
    expect(filterShopItems(sampleItems, 'kitob').map((i) => i.id)).toEqual(['sp2']);
    expect(filterShopItems(sampleItems, 'hujjat').map((i) => i.id)).toEqual(['sp3']);
  });

  it('fetches shop items on client and server with cache tag and revalidate', async () => {
    process.env['API_INTERNAL_URL'] = 'http://127.0.0.1:4000/api';
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify({ items: sampleItems }), { status: 200 })),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(getShopItems()).resolves.toEqual({ items: sampleItems });
    await expect(getShopItemsServer({ locale: 'ru' })).resolves.toEqual({ items: sampleItems });

    const [, serverInit] = fetchMock.mock.calls[1] as [string, RequestInit & { next?: unknown }];
    expect(serverInit.next).toEqual({
      revalidate: SHOP_REVALIDATE_SECONDS,
      tags: [SHOP_CACHE_TAG],
    });
  });

  it('useShopItems loads items into TanStack Query cache', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(new Response(JSON.stringify({ items: sampleItems }), { status: 200 })),
        ),
    );

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useShopItems(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.items).toEqual(sampleItems);
    expect(client.getQueryData(shopKeys.list())).toEqual({ items: sampleItems });
  });

  it('ShopItemCard renders localized fields, formatted price, and invokes onOrder', async () => {
    const user = userEvent.setup();
    const onOrder = vi.fn();

    const { rerender } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <ShopItemCard item={sampleItems[0]!} onOrder={onOrder} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.shop.categories.testBazasi)).toBeInTheDocument();
    expect(screen.getByText('49 000 soʻm')).toHaveClass('tabular-nums');
    expect(screen.getByText('Milliy Sertifikat 800+ savollar bazasi')).toBeInTheDocument();
    expect(screen.getByText('PDF va DOCX formatda savollar')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: uzMessages.shop.orderButton }));
    expect(onOrder).toHaveBeenCalledWith(sampleItems[0], expect.any(HTMLButtonElement));

    rerender(
      <NextIntlClientProvider locale="ru" messages={ruMessages}>
        <ShopItemCard item={sampleItems[0]!} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('База тестов 800+')).toBeInTheDocument();
    expect(screen.getByText('49 000 сум')).toBeInTheDocument();
  });
});
