import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { certificateKeys } from '@/entities/certificate';
import { duelKeys } from '@/entities/duel';
import { sessionKeys, type SessionUser } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import { DUEL_PAGE_SIZE_DEFAULT } from '@/shared/config';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ProfileView } from './profile-view';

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
    usePathname: () => '/profil',
    useRouter: () => ({ replace: replaceMock }),
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

const adminUser: SessionUser = {
  id: 'u-admin',
  email: 'owner@myhuquqpro.uz',
  name: 'Nodirbek Jalilov',
  role: 'admin',
  isOwner: true,
  locale: 'uz',
  proUntil: null,
  coins: 1250,
  xp: 3400,
  rank: {
    key: 'prokuror',
    label: 'Prokuror',
    icon: 'shield-check',
    minXp: 3000,
    nextMinXp: 4000,
    nextLabel: 'Sudya',
  },
  attemptsCount: 12,
  bestPercent: 95,
  bestGrade: 'A+',
};

function renderProfileView(client: QueryClient) {
  if (client.getQueryData(certificateKeys.mine()) === undefined) {
    client.setQueryData(certificateKeys.mine(), { items: [] });
  }
  if (client.getQueryData(duelKeys.mineList(1, DUEL_PAGE_SIZE_DEFAULT)) === undefined) {
    client.setQueryData(duelKeys.mineList(1, DUEL_PAGE_SIZE_DEFAULT), {
      items: [],
      total: 0,
      page: 1,
      size: DUEL_PAGE_SIZE_DEFAULT,
    });
  }
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <ProfileView />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('ProfileView', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    replaceMock.mockReset();
    toastSuccessMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('redirects unauthenticated visitors to login', async () => {
    const client = new QueryClient();
    client.setQueryData(sessionKeys.me(), null);

    renderProfileView(client);

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/kirish'));
    expect(screen.queryByText(uzMessages.profile.editTitle)).not.toBeInTheDocument();
  });

  it('renders user text safely (no XSS), admin badge, stats, links, and logout button', () => {
    const client = new QueryClient();
    const xssName = '<img src=x onerror=alert(1)>';
    client.setQueryData(sessionKeys.me(), {
      ...adminUser,
      name: xssName,
    });

    const { container } = renderProfileView(client);

    expect(screen.getByRole('heading', { level: 1, name: xssName })).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('owner@myhuquqpro.uz')).toBeInTheDocument();
    expect(screen.getByText(uzMessages.profile.adminBadge)).toBeInTheDocument();
    expect(screen.getAllByText(uzMessages.profile.proActive).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(uzMessages.profile.subscriptionLabel)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Obuna/ })).toHaveAttribute('href', '/pro');
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('1 250')).toBeInTheDocument();
    expect(screen.getByText('Prokuror')).toBeInTheDocument();
    expect(screen.getByText('3 400 XP')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Prokuror' })).toHaveAttribute(
      'aria-valuenow',
      '40',
    );
    expect(screen.getByText('Keyingi: Sudya — 600 XP qoldi')).toBeInTheDocument();
    expect(screen.getByText('95%')).toBeInTheDocument();
    const bestGradeBadge = screen.getByText('A+');
    expect(bestGradeBadge).toBeInTheDocument();
    expect(bestGradeBadge).toHaveClass('bg-success-soft', 'text-success-soft-foreground');
    expect(screen.getByRole('link', { name: uzMessages.profile.resultsLink })).toHaveAttribute(
      'href',
      '/profil/natijalar',
    );
    expect(screen.getByRole('link', { name: uzMessages.profile.mistakesLink })).toHaveAttribute(
      'href',
      '/profil/xatolar',
    );
    expect(screen.getByRole('button', { name: uzMessages.auth.signOut })).toBeInTheDocument();
  });

  it('shows maxRankReached and dash best score when user is at top rank with no attempts', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), {
      ...adminUser,
      xp: 8500,
      rank: {
        key: 'huquq_akademigi',
        label: 'Huquq akademigi',
        icon: 'award',
        minXp: 8000,
        nextMinXp: null,
        nextLabel: null,
      },
      attemptsCount: 0,
      bestPercent: null,
      bestGrade: null,
    });

    renderProfileView(client);

    expect(screen.getByText('Huquq akademigi')).toBeInTheDocument();
    expect(screen.getByText(uzMessages.profile.maxRankReached)).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('wraps long 60-character names cleanly without truncating', () => {
    const longName = 'A'.repeat(60);
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), {
      ...adminUser,
      name: longName,
    });

    renderProfileView(client);

    const heading = screen.getByRole('heading', { level: 1, name: longName });
    expect(heading).toHaveClass('min-w-0', 'max-w-full', '[overflow-wrap:anywhere]');
    expect(heading).not.toHaveClass('truncate');
  });

  it('clears session and avoids invalidCredentials error when PATCH /api/me returns 401', async () => {
    const user = userEvent.setup();
    const initialUser: SessionUser = {
      ...adminUser,
      role: 'user',
      isOwner: false,
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.endsWith('/auth/refresh')) {
          return Promise.resolve(new Response(null, { status: 401 }));
        }
        return Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Expired' } }), {
            status: 401,
          }),
        );
      }),
    );

    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
    client.setQueryData(sessionKeys.me(), initialUser);

    renderProfileView(client);

    const nameInput = screen.getByLabelText(uzMessages.auth.nameLabel);
    await user.clear(nameInput);
    await user.type(nameInput, 'Yangi Ism');
    await user.click(screen.getByRole('button', { name: uzMessages.profile.saveButton }));

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/kirish'));
    expect(client.getQueryData(sessionKeys.me())).toBeNull();
    expect(screen.queryByText(uzMessages.auth.errors.invalidCredentials)).not.toBeInTheDocument();
  });

  it('validates and submits profile edits to PATCH /api/me', async () => {
    const user = userEvent.setup();
    const initialUser: SessionUser = {
      ...adminUser,
      role: 'user',
      isOwner: false,
    };
    const updatedUser: SessionUser = {
      ...initialUser,
      name: 'Ali Valiyev',
      locale: 'ru',
    };

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/me') && init?.method === 'PATCH') {
        return Promise.resolve(new Response(JSON.stringify(updatedUser), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify(initialUser), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
    client.setQueryData(sessionKeys.me(), initialUser);

    renderProfileView(client);

    expect(screen.queryByText(uzMessages.profile.adminBadge)).not.toBeInTheDocument();
    expect(screen.getByText(uzMessages.profile.freePlan)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.pro.free)).toBeInTheDocument();

    const saveButton = screen.getByRole('button', { name: uzMessages.profile.saveButton });
    expect(saveButton).toHaveAttribute('aria-disabled', 'true');

    const nameInput = screen.getByLabelText(uzMessages.auth.nameLabel);
    await user.clear(nameInput);
    await user.type(nameInput, 'A');
    await user.click(saveButton);

    expect(screen.getByText(uzMessages.auth.validation.nameLength)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.clear(nameInput);
    await user.type(nameInput, 'Ali Valiyev');
    await user.click(screen.getByLabelText(uzMessages.profile.localeLabel));
    await user.click(await screen.findByRole('option', { name: uzMessages.nav.locales.ru }));
    await user.click(screen.getByRole('button', { name: uzMessages.profile.saveButton }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/me');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(String(init.body))).toEqual({ name: 'Ali Valiyev', locale: 'ru' });
    expect(toastSuccessMock).toHaveBeenCalledWith(uzMessages.profile.saved);
    expect(replaceMock).toHaveBeenCalledWith('/profil', { locale: 'ru' });
  });

  it('maps bestPercent badge variant to warning for 50-69% and destructive below 50%', () => {
    const warningClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    warningClient.setQueryData(sessionKeys.me(), {
      ...adminUser,
      bestPercent: 55,
      bestGrade: 'C+',
    });

    const { unmount } = renderProfileView(warningClient);
    expect(screen.getByText('C+')).toHaveClass('bg-warning-soft', 'text-warning-soft-foreground');
    unmount();

    const destructiveClient = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
    destructiveClient.setQueryData(sessionKeys.me(), {
      ...adminUser,
      bestPercent: 40,
      bestGrade: 'not_ready',
    });

    renderProfileView(destructiveClient);
    expect(screen.getByText(uzMessages.practice.gradeNotReady)).toHaveClass(
      'bg-destructive-soft',
      'text-destructive-soft-foreground',
    );
  });

  it('renders user certificates from CertificateList in ProfileView', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), adminUser);
    client.setQueryData(certificateKeys.mine(), {
      items: [
        {
          id: 'cert-1',
          publicCode: 'MHP-2345-ABCD',
          topicId: 'constitution',
          topicName: { uz: 'Konstitutsiyaviy huquq' },
          attemptId: 'att-1',
          holderName: 'Nodirbek Jalilov',
          percent: 95,
          grade: 'A+',
          issuedAt: '2026-12-08T10:00:00.000Z',
        },
      ],
    });

    renderProfileView(client);

    expect(screen.getByText(uzMessages.certificate.listTitle)).toBeInTheDocument();
    expect(screen.getByText('Konstitutsiyaviy huquq')).toBeInTheDocument();
    expect(screen.getByText('MHP-2345-ABCD')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uzMessages.certificate.verifyLink })).toHaveAttribute(
      'href',
      '/sertifikat/MHP-2345-ABCD',
    );
  });

  it('renders fallback heading safely when user name is empty', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), {
      ...adminUser,
      name: '',
    });

    renderProfileView(client);

    expect(screen.getByRole('heading', { level: 1, name: adminUser.email ?? '' })).toBeVisible();
  });
});
