import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { sessionKeys, type SessionUser } from '@/entities/session';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { PasswordResetView } from './password-reset-view';

const { replaceMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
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

const sampleUser: SessionUser = {
  id: 'u-1',
  email: 'ali@example.uz',
  name: 'Ali Valiyev',
  role: 'user',
  isOwner: false,
  locale: 'uz',
  proUntil: null,
  coins: 0,
  xp: 0,
  rank: {
    key: 'talaba',
    label: 'Talaba',
    icon: 'graduation-cap',
    minXp: 0,
    nextMinXp: 200,
    nextLabel: 'Stajyor',
  },
  attemptsCount: 0,
  bestPercent: null,
  bestGrade: null,
};

describe('PasswordResetView', () => {
  beforeEach(() => {
    replaceMock.mockReset();
    window.history.replaceState({}, '', '/parol-tiklash');
  });

  afterEach(() => {
    window.history.replaceState({}, '', '/');
  });

  it('renders forgot-password form when no token is provided', () => {
    const client = new QueryClient();
    client.setQueryData(sessionKeys.me(), null);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <PasswordResetView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: uzMessages.authViews.passwordReset.forgotTitle,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: uzMessages.auth.sendResetLink })).toBeInTheDocument();
  });

  it('captures token, strips ?token= from URL, and stays in reset mode if prop clears', () => {
    window.history.replaceState({}, '', '/parol-tiklash?token=reset-token-123');
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);

    const { rerender } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <PasswordResetView token="reset-token-123" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(window.location.pathname).toBe('/parol-tiklash');
    expect(window.location.search).toBe('');
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: uzMessages.authViews.passwordReset.resetTitle,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: uzMessages.auth.resetPassword })).toBeInTheDocument();

    rerender(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <PasswordResetView token={undefined} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: uzMessages.authViews.passwordReset.resetTitle,
      }),
    ).toBeInTheDocument();
  });

  it('allows signed-in users to complete password reset when token is provided', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), sampleUser);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <PasswordResetView token="reset-token-123" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(replaceMock).not.toHaveBeenCalled();
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: uzMessages.authViews.passwordReset.resetTitle,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: uzMessages.auth.resetPassword })).toBeInTheDocument();
  });

  it('redirects signed-in users to profile when no token is present', async () => {
    const client = new QueryClient();
    client.setQueryData(sessionKeys.me(), sampleUser);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <PasswordResetView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/profil'));
  });
});
