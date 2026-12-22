import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { duelKeys, type DuelViewResponse } from '@/entities/duel';
import { sessionKeys, type SessionUser } from '@/entities/session';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { DuelRoomView } from './index';

vi.mock('@/widgets/duel-live', () => ({
  DuelLiveRoom: ({ duel }: { duel: DuelViewResponse }) => (
    <div data-testid="live-duel-room">{duel.slug}</div>
  ),
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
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

function renderRoom(slug: string, user: SessionUser | null, duel?: DuelViewResponse) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(sessionKeys.me(), user);
  if (duel) {
    client.setQueryData(duelKeys.detail(slug), duel);
  }
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <DuelRoomView slug={slug} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function expectSoleHeading(name: string) {
  expect(screen.getByRole('heading', { level: 1, name })).toBeInTheDocument();
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
}

describe('views/duel-room', () => {
  it.each([
    { finished: false, status: 'waiting' as const, title: uzMessages.duel.creatorPlayingTitle },
    {
      finished: true,
      status: 'in_progress' as const,
      title: uzMessages.duel.opponentPlayingTitle.replace('{name}', 'Vali'),
    },
  ])('titles the creator $status screen with a level 1 heading', ({ finished, status, title }) => {
    renderRoom('Abc1234567', signedInUser, {
      slug: 'Abc1234567',
      mode: 'link',
      status,
      questionCount: 25,
      expiresAt: '2026-12-15T12:00:00.000Z',
      finishedAt: null,
      seats: [
        {
          seat: 1,
          name: 'Ali Valiyev',
          finished,
          correctCount: finished ? 20 : null,
          durationMs: finished ? 255_000 : null,
          result: null,
        },
        {
          seat: 2,
          name: 'Vali',
          finished: false,
          correctCount: null,
          durationMs: null,
          result: null,
        },
      ],
      me: { seat: 1, attemptId: '11111111-1111-4111-8111-111111111111' },
    });

    expectSoleHeading(title);
  });

  it('shows sign-in prompt with returnUrl for signed-out visitors', () => {
    renderRoom('Abc1234567', null);

    expectSoleHeading(uzMessages.duel.authPromptTitle);
    expect(screen.getByRole('link', { name: uzMessages.auth.signIn })).toHaveAttribute(
      'href',
      '/kirish?next=%2Fduel%2FAbc1234567',
    );
    expect(screen.getByRole('link', { name: uzMessages.auth.register })).toHaveAttribute(
      'href',
      '/royxatdan-otish?next=%2Fduel%2FAbc1234567',
    );
  });

  it('shows waiting creator share box when seat 1 finished and waiting for opponent', () => {
    renderRoom('Abc1234567', signedInUser, {
      slug: 'Abc1234567',
      mode: 'link',
      status: 'waiting',
      questionCount: 25,
      expiresAt: '2026-12-15T12:00:00.000Z',
      finishedAt: null,
      seats: [
        {
          seat: 1,
          name: 'Ali Valiyev',
          finished: true,
          correctCount: 20,
          durationMs: 255_000,
          result: null,
        },
      ],
      me: {
        seat: 1,
        attemptId: '11111111-1111-4111-8111-111111111111',
      },
    });

    expectSoleHeading(uzMessages.duel.title);
    expect(screen.getByLabelText(uzMessages.duel.shareLinkLabel)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: uzMessages.duel.copyLink })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uzMessages.duel.shareTelegram })).toHaveAttribute(
      'href',
      expect.stringContaining('t.me/share/url'),
    );
  });

  it('shows invite state with creator name (XSS-safe), score, time, and accept button', () => {
    const xssName = '<script>alert(1)</script>';
    const { container } = renderRoom('Abc1234567', signedInUser, {
      slug: 'Abc1234567',
      mode: 'link',
      status: 'waiting',
      questionCount: 25,
      expiresAt: '2026-12-15T12:00:00.000Z',
      finishedAt: null,
      seats: [
        {
          seat: 1,
          name: xssName,
          finished: true,
          correctCount: 21,
          durationMs: 255_000,
          result: null,
        },
      ],
      me: null,
    });

    expectSoleHeading(`${xssName} sizni duelga chorladi`);
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('21 / 25')).toBeInTheDocument();
    expect(screen.getByText('04:15')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: uzMessages.duel.acceptChallenge }),
    ).toBeInTheDocument();
  });

  it('shows creator still playing state for visitor and creator', () => {
    renderRoom('Abc1234567', signedInUser, {
      slug: 'Abc1234567',
      mode: 'link',
      status: 'waiting',
      questionCount: 25,
      expiresAt: '2026-12-15T12:00:00.000Z',
      finishedAt: null,
      seats: [
        {
          seat: 1,
          name: 'Dilshod',
          finished: false,
          correctCount: null,
          durationMs: null,
          result: null,
        },
      ],
      me: null,
    });

    expectSoleHeading('Dilshod hali testni yakunlamagan');
    expect(screen.getByRole('button', { name: uzMessages.duel.refreshButton })).toBeInTheDocument();
  });

  it('shows in-progress state for seated seat 2', () => {
    renderRoom('Abc1234567', signedInUser, {
      slug: 'Abc1234567',
      mode: 'link',
      status: 'in_progress',
      questionCount: 25,
      expiresAt: '2026-12-15T12:00:00.000Z',
      finishedAt: null,
      seats: [
        {
          seat: 1,
          name: 'Dilshod',
          finished: true,
          correctCount: 18,
          durationMs: 300_000,
          result: null,
        },
        {
          seat: 2,
          name: 'Ali Valiyev',
          finished: false,
          correctCount: null,
          durationMs: null,
          result: null,
        },
      ],
      me: {
        seat: 2,
        attemptId: '22222222-2222-4222-8222-222222222222',
      },
    });

    expectSoleHeading(uzMessages.duel.inProgressTitle);
    expect(screen.getByRole('link', { name: uzMessages.duel.continuePlaying })).toHaveAttribute(
      'href',
      '/test/22222222-2222-4222-8222-222222222222',
    );
  });

  it('shows seat taken state for third visitor', () => {
    renderRoom('Abc1234567', signedInUser, {
      slug: 'Abc1234567',
      mode: 'link',
      status: 'in_progress',
      questionCount: 25,
      expiresAt: '2026-12-15T12:00:00.000Z',
      finishedAt: null,
      seats: [
        {
          seat: 1,
          name: 'Dilshod',
          finished: true,
          correctCount: 18,
          durationMs: 300_000,
          result: null,
        },
        {
          seat: 2,
          name: 'Vali',
          finished: false,
          correctCount: null,
          durationMs: null,
          result: null,
        },
      ],
      me: null,
    });

    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.duel.seatTakenTitle }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('shows seat taken heading for a live duel visitor', () => {
    renderRoom('LiveSlug12', signedInUser, {
      slug: 'LiveSlug12',
      mode: 'live',
      status: 'in_progress',
      questionCount: 25,
      expiresAt: '2026-12-15T12:00:00.000Z',
      finishedAt: null,
      seats: [],
      me: null,
    });

    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.duel.seatTakenTitle }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('shows expired state when duel is expired', () => {
    renderRoom('Abc1234567', signedInUser, {
      slug: 'Abc1234567',
      mode: 'link',
      status: 'expired',
      questionCount: 25,
      expiresAt: '2026-12-01T12:00:00.000Z',
      finishedAt: null,
      seats: [],
      me: null,
    });

    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.duel.expiredTitle }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('shows DuelResult when duel is finished', () => {
    renderRoom('Abc1234567', signedInUser, {
      slug: 'Abc1234567',
      mode: 'link',
      status: 'finished',
      questionCount: 25,
      expiresAt: '2026-12-15T12:00:00.000Z',
      finishedAt: '2026-12-08T12:00:00.000Z',
      seats: [
        {
          seat: 1,
          name: 'Ali Valiyev',
          finished: true,
          correctCount: 22,
          durationMs: 240_000,
          result: 'win',
        },
        {
          seat: 2,
          name: 'Vali',
          finished: true,
          correctCount: 19,
          durationMs: 260_000,
          result: 'lose',
        },
      ],
      me: {
        seat: 1,
        attemptId: '11111111-1111-4111-8111-111111111111',
      },
    });

    expect(screen.getByText(uzMessages.duel.outcomeWinTitle)).toBeInTheDocument();
    expect(screen.getByText('Ali Valiyev (Siz)')).toBeInTheDocument();
    expect(screen.getByText('22 / 25')).toBeInTheDocument();
  });

  it('shows abandoned card when duel status is abandoned', () => {
    renderRoom('LiveSlug12', signedInUser, {
      slug: 'LiveSlug12',
      mode: 'live',
      status: 'abandoned',
      questionCount: 25,
      expiresAt: '2026-12-15T12:00:00.000Z',
      finishedAt: '2026-12-08T12:00:00.000Z',
      seats: [],
      me: null,
    });

    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.duel.abandonedTitle }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText(uzMessages.duel.abandonedDescription)).toBeInTheDocument();
  });

  it('shows live invite for unseated visitor and dynamically loads DuelLiveRoom for seated player', async () => {
    renderRoom('LiveSlug12', signedInUser, {
      slug: 'LiveSlug12',
      mode: 'live',
      status: 'waiting',
      questionCount: 25,
      expiresAt: '2026-12-15T12:00:00.000Z',
      finishedAt: null,
      seats: [
        {
          seat: 1,
          name: 'Dilshod',
          finished: false,
          correctCount: null,
          durationMs: null,
          result: null,
        },
      ],
      me: null,
    });

    expectSoleHeading('Dilshod sizni duelga chorladi');
    expect(
      screen.getByRole('button', { name: uzMessages.duel.acceptChallenge }),
    ).toBeInTheDocument();

    renderRoom('LiveSlug99', signedInUser, {
      slug: 'LiveSlug99',
      mode: 'live',
      status: 'waiting',
      questionCount: 25,
      expiresAt: '2026-12-15T12:00:00.000Z',
      finishedAt: null,
      seats: [
        {
          seat: 1,
          name: 'Ali Valiyev',
          finished: false,
          correctCount: null,
          durationMs: null,
          result: null,
        },
      ],
      me: {
        seat: 1,
        attemptId: null,
      },
    });

    expect(await screen.findByTestId('live-duel-room')).toHaveTextContent('LiveSlug99');
  });
});
