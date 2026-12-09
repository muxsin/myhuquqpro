import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys } from '@/entities/attempt';
import { duelKeys } from '@/entities/duel';
import { sessionKeys, type SessionUser } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { DuelInvite } from './index';

const { pushMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ push: pushMock, replace: vi.fn() }),
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

const signedInUser: SessionUser = {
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

describe('features/create-duel', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    pushMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows sign-in prompt with return URL for guests', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <DuelInvite />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.duel.guestCreateTitle)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uzMessages.auth.signIn })).toHaveAttribute(
      'href',
      '/kirish?next=%2Fduel',
    );
  });

  it('creates a link duel and navigates to /test/[attemptId]', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          slug: 'Abc1234567',
          attemptId: '33333333-3333-4333-8333-333333333333',
        }),
        { status: 201 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), signedInUser);
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <DuelInvite />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.duel.createButton }));

    await waitFor(() =>
      expect(pushMock).toHaveBeenCalledWith('/test/33333333-3333-4333-8333-333333333333'),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: duelKeys.all,
      refetchType: 'none',
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: attemptKeys.active(),
      refetchType: 'none',
    });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ mode: 'link' });
  });

  it('shows rate-limit error when POST /duels returns 429', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Slow down' } }), {
          status: 429,
        }),
      ),
    );

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), signedInUser);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <DuelInvite />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.duel.createButton }));

    expect(await screen.findByText(uzMessages.duel.errors.rateLimited)).toBeInTheDocument();
  });

  it('switches to live mode, navigates to /duel/[slug], and handles 409/503 errors', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ slug: 'LiveSlug12', attemptId: null }), {
        status: 201,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), signedInUser);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <DuelInvite />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('radio', { name: uzMessages.duel.modeLiveTitle }));
    expect(screen.getByText(uzMessages.duel.createCardTitle)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.duel.createCardDescription)).toBeInTheDocument();
    expect(
      screen.getAllByText('25 ta savol, har biri 30 soniya. Jonli xona 15 daqiqa ochiq turadi.'),
    ).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: uzMessages.duel.createButton }));

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/duel/LiveSlug12'));
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ mode: 'live' });

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: { code: 'DUEL_ALREADY_ACTIVE', message: 'Conflict' } }),
        { status: 409 },
      ),
    );
    await user.click(screen.getByRole('button', { name: uzMessages.duel.createButton }));
    expect(await screen.findByText(uzMessages.duel.errors.alreadyInLiveDuel)).toBeInTheDocument();

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: 'LIVE_UNAVAILABLE', message: 'Redis down' } }), {
        status: 503,
      }),
    );
    await user.click(screen.getByRole('button', { name: uzMessages.duel.createButton }));
    expect(await screen.findByText(uzMessages.duel.errors.liveUnavailable)).toBeInTheDocument();
  });
});
