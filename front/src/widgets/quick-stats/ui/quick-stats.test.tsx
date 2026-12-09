import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sessionKeys, type SessionUser } from '@/entities/session';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { QuickStats } from './quick-stats';

const signedInUser: SessionUser = {
  id: 'u-1',
  email: 'ali@example.uz',
  name: 'Ali',
  role: 'user',
  isOwner: false,
  locale: 'uz',
  proUntil: '2099-01-01T00:00:00.000Z',
  coins: 250,
  xp: 500,
  rank: {
    key: 'huquqshunos',
    label: 'Huquqshunos',
    icon: 'scale',
    minXp: 500,
    nextMinXp: 1000,
    nextLabel: 'Ekspert',
  },
  attemptsCount: 14,
  bestPercent: 92,
  bestGrade: 'A+',
};

function renderQuickStats(user: SessionUser | null | 'loading', topicsCount = 12) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  if (user !== 'loading') {
    client.setQueryData(sessionKeys.me(), user);
  }

  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <QuickStats topicsCount={topicsCount} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('QuickStats', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows topic count and guest prompt without personal stats when signed out', () => {
    renderQuickStats(null, 12);

    expect(screen.getByText('12 ta mavzu')).toBeInTheDocument();
    expect(screen.getByText(uzMessages.quickStats.guestPrompt)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uzMessages.quickStats.signInAction })).toHaveAttribute(
      'href',
      '/kirish',
    );
    expect(screen.getByRole('link', { name: uzMessages.quickStats.startAction })).toHaveAttribute(
      'href',
      '/testlar',
    );
    expect(screen.queryByText(uzMessages.quickStats.attemptsLabel)).not.toBeInTheDocument();
    expect(screen.queryByText(uzMessages.quickStats.bestResultLabel)).not.toBeInTheDocument();
  });

  it('shows personal stats and PRO badge when signed in', () => {
    renderQuickStats(signedInUser, 12);

    expect(screen.getByText('12 ta mavzu')).toBeInTheDocument();
    expect(screen.getByText(uzMessages.quickStats.attemptsLabel)).toBeInTheDocument();
    expect(screen.getByText('14')).toBeInTheDocument();
    expect(screen.getByText('92%')).toBeInTheDocument();
    expect(screen.getByText('A+')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PRO' })).toHaveAttribute('href', '/pro');
  });

  it('renders loading skeletons while session is pending', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    renderQuickStats('loading', 12);

    expect(screen.getByText('12 ta mavzu')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();
  });
});
