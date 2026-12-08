import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type * as NextNavigationModule from 'next/navigation';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shopKeys, type ShopItem, type ShopResponse } from '@/entities/shop-item';
import { resetAuthRefreshState } from '@/shared/api';
import { CONTACTS, ROUTES } from '@/shared/config';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ShopView } from './index';

const { replaceMock, searchParamsState } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  searchParamsState: { current: new URLSearchParams() },
}));

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return {
    ...actual,
    useSearchParams: () => searchParamsState.current,
  };
});

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ replace: replaceMock }),
  };
});

const sampleItems: readonly ShopItem[] = [
  {
    id: 'sp1',
    category: 'Test bazasi',
    title: { uz: 'Milliy Sertifikat 800+ savollar bazasi' },
    description: { uz: 'PDF va DOCX formatda' },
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

function renderShopView(client: QueryClient, initialData?: ShopResponse) {
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <ShopView initialData={initialData} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('views/shop', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    replaceMock.mockReset();
    searchParamsState.current = new URLSearchParams();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders loading skeleton and error retry state', async () => {
    const user = userEvent.setup();
    let fail = true;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => {
        if (fail) {
          return Promise.resolve(new Response(null, { status: 500 }));
        }
        return Promise.resolve(
          new Response(JSON.stringify({ items: sampleItems }), { status: 200 }),
        );
      }),
    );

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderShopView(client);

    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();
    expect(await screen.findByText(uzMessages.shop.loadError)).toBeInTheDocument();

    fail = false;
    await user.click(screen.getByRole('button', { name: uzMessages.common.retry }));
    expect(await screen.findByText('Milliy Sertifikat 800+ savollar bazasi')).toBeInTheDocument();
  });

  it('filters by 4 category chips, hides Xizmat/Audio outside Barchasi, shows empty state, and opens OrderDialog', async () => {
    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    const initialData: ShopResponse = { items: [...sampleItems] };
    client.setQueryData(shopKeys.list(), initialData);

    renderShopView(client, initialData);

    expect(screen.getByRole('heading', { level: 1, name: uzMessages.shop.title })).toBeVisible();
    expect(screen.getByText('Milliy Sertifikat 800+ savollar bazasi')).toBeInTheDocument();
    expect(screen.getByText('Konstitutsiya konspekti')).toBeInTheDocument();
    expect(screen.getByText('Maqola yozish')).toBeInTheDocument();
    expect(screen.getByText('Audio kodekslar')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: uzMessages.shop.chips.kitob }));
    expect(replaceMock).toHaveBeenCalledWith(`${ROUTES.shop}?category=kitob`, { scroll: false });
    expect(screen.getByText('Konstitutsiya konspekti')).toBeInTheDocument();
    expect(screen.queryByText('Milliy Sertifikat 800+ savollar bazasi')).not.toBeInTheDocument();
    expect(screen.queryByText('Maqola yozish')).not.toBeInTheDocument();
    expect(screen.queryByText('Audio kodekslar')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: uzMessages.shop.chips.hujjat }));
    expect(replaceMock).toHaveBeenCalledWith(`${ROUTES.shop}?category=hujjat`, { scroll: false });
    expect(screen.getByText(uzMessages.shop.emptyTitle)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: uzMessages.shop.resetFilter }));
    expect(replaceMock).toHaveBeenCalledWith(ROUTES.shop, { scroll: false });
    expect(screen.getByText('Milliy Sertifikat 800+ savollar bazasi')).toBeInTheDocument();

    const orderButtons = screen.getAllByRole('button', { name: uzMessages.shop.orderButton });
    await user.click(orderButtons[0]!);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeVisible();
    expect(dialog).toHaveTextContent('Milliy Sertifikat 800+ savollar bazasi');
    expect(dialog).toHaveTextContent(CONTACTS.cardNumber);
    expect(dialog).toHaveTextContent(CONTACTS.telegramHandle);
  });
});
