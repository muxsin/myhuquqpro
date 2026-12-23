import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys } from '@/entities/attempt';
import { certificateKeys } from '@/entities/certificate';
import { courseKeys } from '@/entities/course-progress';
import { sessionKeys, type SessionUser } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { RegisterForm } from './register-form';

const { replaceMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ replace: replaceMock }),
  };
});

const registeredUser: SessionUser = {
  id: 'u-2',
  email: 'dilnoza@example.uz',
  name: 'Dilnoza Karimova',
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

function renderRegisterForm(client: QueryClient) {
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <RegisterForm />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('RegisterForm', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    replaceMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('validates name length, email, and minimum 8-char password', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    renderRegisterForm(new QueryClient());

    await user.type(screen.getByLabelText(uzMessages.auth.nameLabel), 'A');
    await user.type(screen.getByLabelText(uzMessages.auth.emailLabel), 'bad-email');
    await user.type(screen.getByLabelText(uzMessages.auth.passwordLabel), 'short');
    await user.click(screen.getByRole('button', { name: uzMessages.auth.register }));

    expect(screen.getByText(uzMessages.auth.validation.nameLength)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.auth.validation.emailInvalid)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.auth.validation.passwordMin)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('submits valid registration, stores user in cache, and redirects', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(registeredUser), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient();
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');
    renderRegisterForm(client);

    await user.type(screen.getByLabelText(uzMessages.auth.nameLabel), 'Dilnoza Karimova');
    await user.type(screen.getByLabelText(uzMessages.auth.emailLabel), 'dilnoza@example.uz');
    await user.type(screen.getByLabelText(uzMessages.auth.passwordLabel), 'strongpass8');
    await user.click(screen.getByRole('button', { name: uzMessages.auth.register }));

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/profil'));
    expect(client.getQueryData(sessionKeys.me())).toEqual(registeredUser);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: courseKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: certificateKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: attemptKeys.all });
  });

  it('shows translated conflict error when email is already registered', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ error: { code: 'EMAIL_TAKEN', message: 'Email exists' } }),
            { status: 409 },
          ),
        ),
    );

    renderRegisterForm(new QueryClient());

    await user.type(screen.getByLabelText(uzMessages.auth.nameLabel), 'Dilnoza Karimova');
    await user.type(screen.getByLabelText(uzMessages.auth.emailLabel), 'dilnoza@example.uz');
    await user.type(screen.getByLabelText(uzMessages.auth.passwordLabel), 'strongpass8');
    await user.click(screen.getByRole('button', { name: uzMessages.auth.register }));

    expect(await screen.findByText(uzMessages.auth.errors.emailTaken)).toBeInTheDocument();
    expect(screen.queryByText('Email exists')).not.toBeInTheDocument();
  });
});
