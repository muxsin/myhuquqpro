import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionKeys } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { LogoutButton } from './logout-button';

const { replaceMock, toastErrorMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: toastErrorMock,
  },
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ replace: replaceMock }),
  };
});

describe('LogoutButton', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    replaceMock.mockReset();
    toastErrorMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('calls /auth/logout, clears TanStack Query cache, and redirects', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient();
    client.setQueryData(sessionKeys.me(), { id: 'u-1' });
    client.setQueryData(['topics'], [{ id: 't-1' }]);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <LogoutButton />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.auth.signOut }));

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/'));
    expect(client.getQueryData(sessionKeys.me())).toBeUndefined();
    expect(client.getQueryData(['topics'])).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('treats 401 on logout as already signed out and clears cache', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Expired' } }), {
          status: 401,
        }),
      ),
    );

    const client = new QueryClient();
    client.setQueryData(sessionKeys.me(), { id: 'u-1' });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <LogoutButton redirectTo="/kirish" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.auth.signOut }));

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/kirish'));
    expect(client.getQueryData(sessionKeys.me())).toBeUndefined();
  });

  it('shows translated error toast if logout fails with 500', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { code: 'INTERNAL', message: 'Boom' } }), {
          status: 500,
        }),
      ),
    );

    const client = new QueryClient();
    client.setQueryData(sessionKeys.me(), { id: 'u-1' });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <LogoutButton />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.auth.signOut }));

    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(uzMessages.auth.errors.generic),
    );
    expect(client.getQueryData(sessionKeys.me())).toEqual({ id: 'u-1' });
    expect(replaceMock).not.toHaveBeenCalled();
  });
});
