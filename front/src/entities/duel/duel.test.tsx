import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetAuthRefreshState } from '@/shared/api';
import uzMessages from '@/shared/i18n/messages/uz.json';
import {
  CreateDuelResponseSchema,
  DuelStatusBadge,
  DuelViewResponseSchema,
  formatDuration,
  JoinDuelResponseSchema,
  MyDuelsResponseSchema,
  useDuel,
  useMyDuels,
} from './index';

function HookHarness({ slug }: { slug: string }) {
  const duelQuery = useDuel(slug);
  const myQuery = useMyDuels({ page: 1, size: 10 });
  return (
    <div>
      <span>{duelQuery.data ? `duel:${duelQuery.data.slug}` : 'duel:none'}</span>
      <span>{myQuery.data ? `mine:${myQuery.data.total}` : 'mine:none'}</span>
    </div>
  );
}

describe('entities/duel', () => {
  afterEach(() => {
    resetAuthRefreshState();
    vi.unstubAllGlobals();
  });

  it('formats durations as mm:ss and handles missing or invalid values', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(undefined)).toBe('—');
    expect(formatDuration(-500)).toBe('—');
    expect(formatDuration(Number.NaN)).toBe('—');
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(125_000)).toBe('02:05');
    expect(formatDuration(3_661_900)).toBe('61:01');
  });

  it('validates valid and rejects malformed duel payloads', () => {
    expect(
      CreateDuelResponseSchema.safeParse({
        slug: 'Abc1234567',
        attemptId: '11111111-1111-4111-8111-111111111111',
      }).success,
    ).toBe(true);
    expect(
      CreateDuelResponseSchema.safeParse({
        slug: '',
        attemptId: 'not-a-uuid',
      }).success,
    ).toBe(false);

    expect(
      JoinDuelResponseSchema.safeParse({
        slug: 'Abc1234567',
        attemptId: '22222222-2222-4222-8222-222222222222',
      }).success,
    ).toBe(true);

    expect(
      DuelViewResponseSchema.safeParse({
        slug: 'Abc1234567',
        mode: 'link',
        status: 'waiting',
        questionCount: 25,
        expiresAt: '2026-12-15T12:00:00.000Z',
        finishedAt: null,
        seats: [
          {
            seat: 1,
            name: 'Ali',
            finished: true,
            correctCount: 20,
            durationMs: 250_000,
            result: null,
          },
        ],
        me: {
          seat: 1,
          attemptId: '11111111-1111-4111-8111-111111111111',
        },
      }).success,
    ).toBe(true);

    expect(
      DuelViewResponseSchema.safeParse({
        slug: 'Abc1234567',
        mode: 'link',
        status: 'unknown_status',
      }).success,
    ).toBe(false);

    expect(
      MyDuelsResponseSchema.safeParse({
        items: [],
        total: 0,
        page: 1,
        size: 10,
      }).success,
    ).toBe(true);
  });

  it('renders localized status labels in DuelStatusBadge', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <div>
          <DuelStatusBadge status="waiting" />
          <DuelStatusBadge status="in_progress" />
          <DuelStatusBadge status="finished" />
          <DuelStatusBadge status="expired" />
          <DuelStatusBadge status="abandoned" />
        </div>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.duel.statuses.waiting)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.duel.statuses.in_progress)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.duel.statuses.finished)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.duel.statuses.expired)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.duel.statuses.abandoned)).toBeInTheDocument();
  });

  it('fetches duel and my-duels via useDuel and useMyDuels', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: string) => {
        if (input.includes('/me/duels')) {
          return Promise.resolve(
            new Response(JSON.stringify({ items: [], total: 3, page: 1, size: 10 }), {
              status: 200,
            }),
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              slug: 'Slug123456',
              mode: 'link',
              status: 'waiting',
              questionCount: 25,
              expiresAt: '2026-12-15T12:00:00.000Z',
              finishedAt: null,
              seats: [],
              me: null,
            }),
            { status: 200 },
          ),
        );
      }),
    );

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <HookHarness slug="Slug123456" />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByText('duel:Slug123456')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText('mine:3')).toBeInTheDocument());
  });
});
