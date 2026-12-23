import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys } from '@/entities/attempt';
import { certificateKeys } from '@/entities/certificate';
import { courseKeys } from '@/entities/course-progress';
import { sessionKeys, type SessionUser } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { LoginForm } from './login-form';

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

const loggedInUser: SessionUser = {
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
  level: null,
};

function renderLoginForm(client: QueryClient) {
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <LoginForm />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('LoginForm', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    replaceMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('validates email and password before sending a request', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    renderLoginForm(new QueryClient());

    await user.click(screen.getByRole('button', { name: uzMessages.auth.signIn }));

    expect(screen.getByText(uzMessages.auth.validation.emailInvalid)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.auth.validation.passwordRequired)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    const forgotLink = screen.getByRole('link', { name: uzMessages.auth.forgotPassword });
    expect(forgotLink).toHaveAttribute('href', '/parol-tiklash');
  });

  it('submits credentials, stores user in session cache, and redirects', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(loggedInUser), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient();
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');
    renderLoginForm(client);

    await user.type(screen.getByLabelText(uzMessages.auth.emailLabel), 'ali@example.uz');
    await user.type(screen.getByLabelText(uzMessages.auth.passwordLabel), 'secret123');
    await user.click(screen.getByRole('button', { name: uzMessages.auth.signIn }));

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/profil'));
    expect(client.getQueryData(sessionKeys.me())).toEqual(loggedInUser);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: courseKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: certificateKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: attemptKeys.all });
  });

  it('shows translated server errors for 401 and 429 without exposing raw text', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ error: { code: 'INVALID_CREDENTIALS', message: 'Raw server msg' } }),
            { status: 401 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Too fast' } }), {
            status: 429,
          }),
        ),
    );

    renderLoginForm(new QueryClient());

    await user.type(screen.getByLabelText(uzMessages.auth.emailLabel), 'ali@example.uz');
    await user.type(screen.getByLabelText(uzMessages.auth.passwordLabel), 'wrongpass');
    await user.click(screen.getByRole('button', { name: uzMessages.auth.signIn }));

    expect(await screen.findByText(uzMessages.auth.errors.invalidCredentials)).toBeInTheDocument();
    expect(screen.queryByText('Raw server msg')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: uzMessages.auth.signIn }));
    expect(await screen.findByText(uzMessages.auth.errors.rateLimited)).toBeInTheDocument();
  });

  it('maps 422 validation details onto fields', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Invalid input',
              details: [{ location: 'body', path: 'email', message: 'Invalid email' }],
            },
          }),
          { status: 422 },
        ),
      ),
    );

    renderLoginForm(new QueryClient());

    await user.type(screen.getByLabelText(uzMessages.auth.emailLabel), 'ali@example.uz');
    await user.type(screen.getByLabelText(uzMessages.auth.passwordLabel), 'secret123');
    await user.click(screen.getByRole('button', { name: uzMessages.auth.signIn }));

    expect(await screen.findByText(uzMessages.auth.validation.emailInvalid)).toBeInTheDocument();
  });
});
