import { QueryClient } from '@tanstack/react-query';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as NextNavigationModule from 'next/navigation';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionKeys } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { renderHeader, sampleUser } from './header-test-utils';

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

describe('SiteHeader', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    replaceMock.mockReset();
    usePathnameMock.mockReturnValue('/testlar');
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

    const nav = screen.getByRole('navigation', { name: uzMessages.nav.mainLabel });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Imtihon', '/imtihon'],
      ['Testlar', '/testlar'],
      ['Kurs', '/kurs'],
      ['Maqolalar', '/maqolalar'],
      ['Doʻkon', '/dokon'],
    ]);
    expect(screen.queryByRole('button', { name: 'Media' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Koʻproq' }));
    expect(
      (await screen.findAllByRole('menuitem')).map((item) => [
        item.textContent,
        item.getAttribute('href'),
      ]),
    ).toEqual([
      ['Duel', '/duel'],
      ['Video', '/video'],
      ['Audio', '/audio'],
      ['Shpargalka', '/shpargalka'],
      ['Legal English', '/legal-english'],
      ['Maslahat', '/maslahat'],
    ]);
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
    expect(screen.getByText('Stajyor').parentElement).toHaveClass('hidden', '2xl:inline-flex');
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

  it('handles HeaderNavMenu toggle, Escape focus return, outside click, menuitem click, and active route highlights', async () => {
    const user = userEvent.setup();
    usePathnameMock.mockReturnValue('/video');
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);

    renderHeader(client);

    const moreTrigger = screen.getByRole('button', { name: uzMessages.nav.more });
    expect(moreTrigger).toHaveClass('bg-primary-soft');

    await user.click(moreTrigger);
    const videosLink = await screen.findByRole('menuitem', { name: uzMessages.nav.videos });
    expect(moreTrigger).toHaveAttribute('aria-expanded', 'true');

    // Inside pointerdown keeps menu open
    fireEvent.pointerDown(videosLink);
    expect(screen.getByRole('menu', { name: uzMessages.nav.more })).toBeInTheDocument();

    // Outside pointerdown closes menu
    fireEvent.pointerDown(document.body);
    await waitFor(() => {
      expect(screen.queryByRole('menu', { name: uzMessages.nav.more })).not.toBeInTheDocument();
    });

    // Escape closes menu and restores focus to trigger
    await user.click(moreTrigger);
    expect(await screen.findByRole('menu', { name: uzMessages.nav.more })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('menu', { name: uzMessages.nav.more })).not.toBeInTheDocument();
    });
    expect(moreTrigger).toHaveFocus();

    // Clicking trigger twice toggles closed
    await user.click(moreTrigger);
    expect(await screen.findByRole('menu', { name: uzMessages.nav.more })).toBeInTheDocument();
    await user.click(moreTrigger);
    await waitFor(() => {
      expect(screen.queryByRole('menu', { name: uzMessages.nav.more })).not.toBeInTheDocument();
    });

    // Clicking a menu item closes the menu
    await user.click(moreTrigger);
    await user.click(await screen.findByRole('menuitem', { name: uzMessages.nav.cheatsheet }));
    await waitFor(() => {
      expect(screen.queryByRole('menu', { name: uzMessages.nav.more })).not.toBeInTheDocument();
    });
  });
});
