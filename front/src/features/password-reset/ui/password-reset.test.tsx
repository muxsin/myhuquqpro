import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionKeys } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ForgotPasswordForm } from './forgot-password-form';
import { ResetPasswordForm } from './reset-password-form';

const { replaceMock, toastSuccessMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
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
    useRouter: () => ({ replace: replaceMock }),
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

function renderWithProviders(ui: ReactNode, client = new QueryClient()) {
  return {
    client,
    ...render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>{ui}</QueryClientProvider>
      </NextIntlClientProvider>,
    ),
  };
}

describe('password-reset forms', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    replaceMock.mockReset();
    toastSuccessMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('ForgotPasswordForm validates email and shows generic sent message on success', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    renderWithProviders(<ForgotPasswordForm />);

    await user.click(screen.getByRole('button', { name: uzMessages.auth.sendResetLink }));
    expect(screen.getByText(uzMessages.auth.validation.emailInvalid)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(uzMessages.auth.emailLabel), 'ali@example.uz');
    await user.click(screen.getByRole('button', { name: uzMessages.auth.sendResetLink }));

    expect(await screen.findByRole('status')).toHaveTextContent(uzMessages.auth.resetRequestSent);
    expect(screen.getByRole('link', { name: uzMessages.auth.backToSignIn })).toHaveAttribute(
      'href',
      '/kirish',
    );
  });

  it('ResetPasswordForm accepts prefilled token, clears session cache, and redirects on success', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient();
    client.setQueryData(sessionKeys.me(), { id: 'u-1' });
    client.setQueryData(['topics'], [{ id: 't-1' }]);

    renderWithProviders(<ResetPasswordForm token="reset-tok-1" />, client);

    expect(screen.queryByLabelText(uzMessages.auth.tokenLabel)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(uzMessages.auth.newPasswordLabel), 'short');
    await user.click(screen.getByRole('button', { name: uzMessages.auth.resetPassword }));
    expect(screen.getByText(uzMessages.auth.validation.passwordMin)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText(uzMessages.auth.newPasswordLabel));
    await user.type(screen.getByLabelText(uzMessages.auth.newPasswordLabel), 'newstrongpass8');
    await user.click(screen.getByRole('button', { name: uzMessages.auth.resetPassword }));

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/kirish'));
    expect(toastSuccessMock).toHaveBeenCalledWith(uzMessages.auth.resetSuccess);
    expect(client.getQueryData(sessionKeys.me())).toBeNull();
    expect(client.getQueryData(['topics'])).toBeUndefined();
  });

  it('ResetPasswordForm renders token input when token prop is missing and translates invalid token errors', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ error: { code: 'RESET_TOKEN_INVALID', message: 'Expired' } }),
            { status: 400 },
          ),
        ),
    );

    renderWithProviders(<ResetPasswordForm />);

    await user.click(screen.getByRole('button', { name: uzMessages.auth.resetPassword }));
    expect(screen.getByText(uzMessages.auth.validation.tokenRequired)).toBeInTheDocument();

    await user.type(screen.getByLabelText(uzMessages.auth.tokenLabel), 'expired-token');
    await user.type(screen.getByLabelText(uzMessages.auth.newPasswordLabel), 'newstrongpass8');
    await user.click(screen.getByRole('button', { name: uzMessages.auth.resetPassword }));

    expect(await screen.findByText(uzMessages.auth.errors.resetTokenInvalid)).toBeInTheDocument();
  });
});
