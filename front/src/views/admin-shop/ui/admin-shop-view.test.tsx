import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { AdminShopView } from './admin-shop-view';

const t = uzMessages.admin.shop;
const tc = uzMessages.admin.content;

const item = {
  id: 'kitob-1',
  category: 'Kitob',
  title: { uz: 'Huquq asoslari' },
  description: { uz: 'Darslik' },
  priceUzs: 150000,
  position: 1,
  isActive: true,
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function renderView() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AdminShopView />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('AdminShopView', () => {
  it('lists items without add or delete actions', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ items: [item] })));
    renderView();

    expect(await screen.findByText('Huquq asoslari')).toBeInTheDocument();
    expect(screen.getByText('150 000 UZS')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Oʻchirish/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /qoʻshish/i })).not.toBeInTheDocument();
  });

  it('patches the price and the visibility flag', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockImplementation((_url: string, init?: RequestInit) =>
        Promise.resolve(init?.method === 'PATCH' ? json({ item }) : json({ items: [item] })),
      );
    vi.stubGlobal('fetch', fetchMock);
    renderView();

    await screen.findByText('Huquq asoslari');
    await user.click(screen.getByRole('button', { name: 'Tahrirlash: Huquq asoslari' }));
    const price = screen.getByLabelText(t.fields.priceUzs);
    await user.clear(price);
    await user.type(price, '120000');
    await user.click(screen.getByRole('checkbox', { name: t.fields.isActive }));
    await user.click(screen.getByRole('button', { name: tc.save }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(1),
    );
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(String(call?.[0])).toContain('/admin/shop/kitob-1');
    const body = JSON.parse(String(call?.[1]?.body)) as Record<string, unknown>;
    expect(body).toMatchObject({ priceUzs: 120000, isActive: false, category: 'Kitob' });
  });
});
