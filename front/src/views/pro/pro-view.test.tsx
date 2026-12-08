import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionKeys, type SessionUser } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ProView } from './index';

const { toastSuccessMock } = vi.hoisted(() => ({
  toastSuccessMock: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: toastSuccessMock,
    error: vi.fn(),
  },
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

const baseUser: SessionUser = {
  id: 'u-1',
  email: 'user@example.com',
  name: 'Ali',
  role: 'user',
  isOwner: false,
  locale: 'uz',
  proUntil: null,
  coins: 1_200,
  xp: 50,
  rank: {
    key: 'talaba',
    label: 'Talaba',
    icon: 'book-open',
    minXp: 0,
    nextMinXp: 100,
    nextLabel: 'Yurist',
  },
  attemptsCount: 0,
  bestPercent: null,
  bestGrade: null,
};

function renderProView(client: QueryClient) {
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <ProView />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('views/pro', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    toastSuccessMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders loading skeleton and error retry state', async () => {
    const user = userEvent.setup();
    let failMe = true;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => {
        if (failMe) {
          return Promise.resolve(new Response(null, { status: 500 }));
        }
        return Promise.resolve(new Response(JSON.stringify(baseUser), { status: 200 }));
      }),
    );

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderProView(client);

    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();
    expect(await screen.findByText(uzMessages.pro.errors.generic)).toBeInTheDocument();

    failMe = false;
    await user.click(screen.getByRole('button', { name: uzMessages.common.retry }));
    expect(await screen.findByText(uzMessages.pro.statusLabel)).toBeInTheDocument();
  });

  it('renders guest offer without coin purchase card when signed out', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);

    renderProView(client);

    expect(screen.getByRole('heading', { level: 1, name: uzMessages.pro.pageTitle })).toBeVisible();
    expect(screen.getByRole('link', { name: uzMessages.pro.guestAction })).toHaveAttribute(
      'href',
      ROUTES.login,
    );
    expect(screen.queryByText(uzMessages.pro.coinBuyTitle)).not.toBeInTheDocument();
  });

  it('shows PRO status date after code redeem and supports coin purchase without any PRO off button', async () => {
    const user = userEvent.setup();
    let currentUser: SessionUser = { ...baseUser, coins: 6_000 };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.endsWith('/pro/redeem')) {
          currentUser = { ...currentUser, proUntil: '2099-05-15T10:00:00.000Z' };
          return Promise.resolve(
            new Response(JSON.stringify({ proUntil: '2099-05-15T10:00:00.000Z', days: 30 }), {
              status: 200,
            }),
          );
        }
        return Promise.resolve(new Response(JSON.stringify(currentUser), { status: 200 }));
      }),
    );

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), currentUser);

    renderProView(client);

    expect(screen.getAllByText(uzMessages.pro.free).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(uzMessages.pro.coinBuyTitle)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /chiqish|off/i })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(uzMessages.pro.codeLabel), 'ABCD-EFGH-JKLM');
    await user.click(screen.getByRole('button', { name: uzMessages.pro.activateButton }));

    await waitFor(() =>
      expect(screen.getByText('PRO faol · 15.05.2099 gacha')).toBeInTheDocument(),
    );
  });
});
