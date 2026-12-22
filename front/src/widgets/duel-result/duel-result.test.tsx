import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import type { DuelViewResponse } from '@/entities/duel';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { DuelResult } from './index';

const finishedDuel: DuelViewResponse = {
  slug: 'Abc1234567',
  mode: 'link',
  status: 'finished',
  questionCount: 25,
  expiresAt: '2026-12-15T12:00:00.000Z',
  finishedAt: '2026-12-08T14:00:00.000Z',
  seats: [
    {
      seat: 1,
      name: 'Ali',
      finished: true,
      correctCount: 20,
      durationMs: 300_000,
      result: 'lose',
    },
    {
      seat: 2,
      name: 'Vali',
      finished: true,
      correctCount: 20,
      durationMs: 280_000,
      result: 'win',
    },
  ],
  me: {
    seat: 2,
    attemptId: '55555555-5555-4555-8555-555555555555',
  },
};

describe('widgets/duel-result', () => {
  it('renders comparison with c / 25, mm:ss, and (Siz) on my seat', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <DuelResult duel={finishedDuel} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.duel.outcomeWinTitle)).toBeInTheDocument();
    expect(screen.getByText('Ali')).toBeInTheDocument();
    expect(screen.getByText('Vali (Siz)')).toBeInTheDocument();
    expect(screen.getAllByText('20 / 25')).toHaveLength(2);
    expect(screen.getByText('05:00')).toBeInTheDocument();
    expect(screen.getByText('04:40')).toBeInTheDocument();
  });

  it('uses the requested heading level for the outcome title', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <DuelResult duel={finishedDuel} titleAs="h1" />
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.duel.outcomeWinTitle }),
    ).toBeInTheDocument();
  });

  it('renders XSS <script> names strictly as React text nodes', () => {
    const xssName = '<script>alert("xss")</script>';
    const { container } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <DuelResult
          duel={{
            ...finishedDuel,
            seats: [
              { ...finishedDuel.seats[0]!, name: xssName },
              { ...finishedDuel.seats[1]!, name: 'Madina' },
            ],
          }}
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(xssName)).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
  });
});
