import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionKeys, type SessionUser } from '@/entities/session';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { LoginView } from './login-view';

const { replaceMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
}));

vi.mock('next/script', () => ({
  default: ({ src }: { src?: string }) => <script data-testid="gis-script" data-src={src} />,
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

describe('LoginView', () => {
  beforeEach(() => {
    replaceMock.mockReset();
  });

  it('renders login form and registration link for guests', () => {
    const client = new QueryClient();
    client.setQueryData(sessionKeys.me(), null);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <LoginView googleClientId="" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.authViews.login.title }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(uzMessages.auth.emailLabel)).toBeInTheDocument();
    expect(screen.getByLabelText(uzMessages.auth.passwordLabel)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: uzMessages.authViews.login.createAccount }),
    ).toHaveAttribute('href', '/royxatdan-otish');
  });

  it('redirects signed-in users away from login', async () => {
    const client = new QueryClient();
    client.setQueryData(sessionKeys.me(), sampleUser);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <LoginView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/profil'));
    expect(screen.queryByLabelText(uzMessages.auth.emailLabel)).not.toBeInTheDocument();
  });
});
