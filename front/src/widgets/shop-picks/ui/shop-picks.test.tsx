import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ShopItem } from '@/entities/shop-item';
import { ROUTES } from '@/shared/config';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { LiveShopPicks, ShopPicks } from '../index';

const item = (id: string, category: ShopItem['category'], position: number): ShopItem => ({
  id,
  category,
  title: { uz: `Material ${id}` },
  description: { uz: 'Tavsif' },
  priceUzs: 49_000,
  position,
});

const items: readonly ShopItem[] = [
  item('book', 'Kitob', 4),
  item('doc', 'Hujjat', 0),
  item('tests', 'Test bazasi', 1),
  item('tests-2', 'Test bazasi', 2),
  item('tests-3', 'Test bazasi', 3),
  item('service', 'Xizmat', 5),
];

function renderWithProviders(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('ShopPicks', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the first materials by position, links to the shop and opens an order dialog', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ShopPicks items={items} limit={3} />);

    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(['Material tests', 'Material tests-2', 'Material tests-3']);
    expect(screen.getByRole('link', { name: uzMessages.shopPicks.allLink })).toHaveAttribute(
      'href',
      ROUTES.shop,
    );

    await user.click(screen.getAllByRole('button', { name: uzMessages.shop.orderButton })[0]!);

    expect(await screen.findByRole('dialog')).toHaveTextContent('Material tests');

    await user.keyboard('{Escape}');

    await vi.waitFor(() =>
      expect(screen.getAllByRole('button', { name: uzMessages.shop.orderButton })[0]).toHaveFocus(),
    );
  });

  it('renders nothing when there is no material to show', () => {
    const { container } = renderWithProviders(
      <ShopPicks items={[item('doc', 'Hujjat', 0)]} limit={4} />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('shows a loading state, then the fetched materials', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ items }), { status: 200 })),
    );

    renderWithProviders(<LiveShopPicks />);

    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 2, name: uzMessages.shopPicks.title }),
    ).toBeInTheDocument();
  });

  it('hides itself when the shop cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 500 })));

    const { container } = renderWithProviders(<LiveShopPicks />);

    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
