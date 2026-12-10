import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type * as NextNavigationModule from 'next/navigation';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionKeys, type SessionUser } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { SiteHeader } from './site-header';

const { replaceMock, usePathnameMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  usePathnameMock: vi.fn(() => '/testlar'),
}));

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return {
    ...actual,
    useSearchParams: () => new URLSearchParams(),
  };
});

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    usePathname: usePathnameMock,
    useRouter: () => ({ replace: replaceMock }),
  };
});

const sampleUser: SessionUser = {
  id: 'u-1',
  email: 'ali@example.uz',
  name: 'Ali Valiyev',
  role: 'user',
  isOwner: false,
  locale: 'uz',
  proUntil: null,
  coins: 120,
  xp: 250,
  rank: {
    key: 'stajyor',
    label: 'Stajyor',
    icon: 'notebook-pen',
    minXp: 200,
    nextMinXp: 500,
    nextLabel: 'Huquqshunos',
  },
  attemptsCount: 4,
  bestPercent: 85,
  bestGrade: 'A',
};

function renderHeader(client: QueryClient) {
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <SiteHeader />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('SiteHeader', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    replaceMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders navigation, highlights active route, and opens More dropdown for guests', async () => {
    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);

    renderHeader(client);

    expect(screen.getByRole('link', { name: 'MyHuquqPro' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Testlar' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Kirish' })).toHaveAttribute('href', '/kirish');
    expect(screen.queryByRole('link', { name: 'Bepul' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'PRO' })).not.toBeInTheDocument();
    expect(screen.queryByText('120')).not.toBeInTheDocument();
    expect(screen.queryByText('Stajyor')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Media' }));
    expect(await screen.findByRole('menuitem', { name: uzMessages.nav.videos })).toHaveAttribute(
      'href',
      '/video',
    );
    expect(screen.getByRole('menuitem', { name: uzMessages.nav.audio })).toHaveAttribute(
      'href',
      '/audio',
    );
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Koʻproq' }));
    expect(await screen.findByRole('menuitem', { name: 'Cheatsheet' })).toHaveAttribute(
      'href',
      '/shpargalka',
    );
    expect(screen.getByRole('menuitem', { name: 'Legal English' })).toBeVisible();
    expect(screen.getByRole('menuitem', { name: 'Maslahat' })).toBeVisible();
    expect(screen.getByRole('menuitem', { name: 'Doʻkon' })).toBeVisible();
  });

  it('renders compact skeleton while session is loading', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined)),
    );

    const client = new QueryClient();
    renderHeader(client);

    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Kirish' })).not.toBeInTheDocument();
  });

  it('shows first name dropdown menu for signed-in users and supports sign out', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/auth/logout')) {
        return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify(sampleUser), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
    client.setQueryData(sessionKeys.me(), sampleUser);

    renderHeader(client);

    const accountTrigger = await screen.findByRole('button', { name: 'Ali' });
    expect(screen.getByRole('link', { name: 'Bepul' })).toHaveAttribute('href', '/pro');
    expect(screen.getByText('120').parentElement).toHaveClass('hidden', 'md:inline-flex');
    expect(screen.getByText('Stajyor').parentElement).toHaveClass('hidden', 'xl:inline-flex');
    await user.click(accountTrigger);

    const menu = await screen.findByRole('menu');
    expect(within(menu).getByText('120')).toBeInTheDocument();
    expect(within(menu).getByText('Stajyor')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: uzMessages.nav.profile })).toHaveAttribute(
      'href',
      '/profil',
    );
    expect(screen.getByRole('menuitem', { name: uzMessages.nav.results })).toHaveAttribute(
      'href',
      '/profil/natijalar',
    );
    expect(screen.getByRole('menuitem', { name: uzMessages.nav.pro })).toHaveAttribute(
      'href',
      '/pro',
    );
    expect(screen.getByRole('menuitem', { name: uzMessages.nav.locales.ru })).toBeVisible();

    await user.click(screen.getByRole('menuitem', { name: uzMessages.auth.signOut }));
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/'));
    expect(client.getQueryData(sessionKeys.me())).toBeNull();
  });

  it('opens mobile navigation sheet with guest or signed-in actions', async () => {
    const user = userEvent.setup();
    const guestClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    guestClient.setQueryData(sessionKeys.me(), null);

    const { unmount } = renderHeader(guestClient);

    await user.click(screen.getByRole('button', { name: 'Menyuni ochish' }));
    const guestDialog = await screen.findByRole('dialog');
    expect(guestDialog).toBeVisible();
    expect(guestDialog).toHaveTextContent(uzMessages.nav.signIn);
    expect(guestDialog).toHaveTextContent(uzMessages.nav.videos);
    expect(guestDialog).toHaveTextContent(uzMessages.nav.audio);

    await user.click(screen.getByRole('button', { name: 'Yopish' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    unmount();

    const authClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    authClient.setQueryData(sessionKeys.me(), sampleUser);
    renderHeader(authClient);

    await user.click(screen.getByRole('button', { name: 'Menyuni ochish' }));
    const authDialog = await screen.findByRole('dialog');
    expect(authDialog).toHaveTextContent('Ali Valiyev');
    expect(authDialog).toHaveTextContent('120');
    expect(authDialog).toHaveTextContent('Stajyor');
    expect(authDialog).toHaveTextContent(uzMessages.nav.profile);
    expect(authDialog).toHaveTextContent(uzMessages.nav.results);
    expect(authDialog).toHaveTextContent(uzMessages.nav.pro);
    expect(authDialog).toHaveTextContent(uzMessages.auth.signOut);
  });

  it('shows active PRO badge in header for PRO users', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), {
      ...sampleUser,
      proUntil: '2099-01-01T00:00:00.000Z',
    });

    renderHeader(client);

    expect(await screen.findByRole('link', { name: 'PRO' })).toHaveAttribute('href', '/pro');
  });

  it('falls back to email or profile label when user name is empty or whitespace', async () => {
    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), {
      ...sampleUser,
      name: '   ',
    });

    renderHeader(client);

    const accountTrigger = await screen.findByRole('button', { name: 'ali@example.uz' });
    await user.click(accountTrigger);
    expect(await screen.findByRole('menuitem', { name: uzMessages.nav.profile })).toBeVisible();
    expect(screen.getAllByText('ali@example.uz')).toHaveLength(2);
  });
});
