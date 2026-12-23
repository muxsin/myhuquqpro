import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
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

describe('MobileNavSheet', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    replaceMock.mockReset();
    usePathnameMock.mockReturnValue('/testlar');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists every section in header order for guests', async () => {
    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    renderHeader(client);

    await user.click(screen.getByRole('button', { name: 'Menyuni ochish' }));
    const dialog = await screen.findByRole('dialog');

    expect(
      within(dialog)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'Imtihon',
      'Testlar',
      'Kurs',
      'Maqolalar',
      'Doʻkon',
      'Duel',
      'Video',
      'Audio',
      'Shpargalka',
      'Legal English',
      'Maslahat',
      uzMessages.nav.signIn,
    ]);

    await user.click(screen.getByRole('button', { name: 'Yopish' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows account actions for signed-in users', async () => {
    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), sampleUser);
    renderHeader(client);

    await user.click(screen.getByRole('button', { name: 'Menyuni ochish' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Ali Valiyev');
    expect(dialog).toHaveTextContent('120');
    expect(dialog).toHaveTextContent('Stajyor');
    expect(dialog).toHaveTextContent(uzMessages.nav.profile);
    expect(dialog).toHaveTextContent(uzMessages.nav.results);
    expect(dialog).toHaveTextContent(uzMessages.nav.pro);
    expect(dialog).toHaveTextContent(uzMessages.auth.signOut);
  });

  it('covers loading state, active nav links, language switcher, and authenticated logout', async () => {
    const user = userEvent.setup();
    usePathnameMock.mockReturnValue('/shpargalka');

    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    const loadingClient = new QueryClient();
    const { unmount: unmountLoading } = renderHeader(loadingClient);
    await user.click(screen.getByRole('button', { name: uzMessages.nav.openMenu }));
    const loadingDialog = await screen.findByRole('dialog');
    expect(
      within(loadingDialog).getByRole('link', { name: uzMessages.nav.cheatsheet }),
    ).toHaveAttribute('aria-current', 'page');
    await user.click(within(loadingDialog).getByRole('link', { name: uzMessages.nav.tests }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    unmountLoading();

    const guestClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    guestClient.setQueryData(sessionKeys.me(), null);
    const { unmount: unmountGuest } = renderHeader(guestClient);
    await user.click(screen.getByRole('button', { name: uzMessages.nav.openMenu }));
    const guestDialog = await screen.findByRole('dialog');
    await user.click(within(guestDialog).getByRole('radio', { name: 'RU' }));
    expect(replaceMock).toHaveBeenCalledWith('/shpargalka', { locale: 'ru' });
    await user.click(within(guestDialog).getByRole('link', { name: uzMessages.nav.signIn }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    unmountGuest();

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.endsWith('/auth/logout')) {
          return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
        }
        return Promise.resolve(new Response(JSON.stringify(sampleUser), { status: 200 }));
      }),
    );
    const authClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    authClient.setQueryData(sessionKeys.me(), { ...sampleUser, name: '   ', email: null });
    renderHeader(authClient);

    await user.click(screen.getByRole('button', { name: uzMessages.nav.openMenu }));
    const authDialog = await screen.findByRole('dialog');
    expect(within(authDialog).getAllByText(uzMessages.nav.profile).length).toBeGreaterThanOrEqual(
      2,
    );
    await user.click(within(authDialog).getByRole('link', { name: uzMessages.nav.results }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: uzMessages.nav.openMenu }));
    const reopenedDialog = await screen.findByRole('dialog');
    await user.click(within(reopenedDialog).getByRole('button', { name: uzMessages.auth.signOut }));
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
