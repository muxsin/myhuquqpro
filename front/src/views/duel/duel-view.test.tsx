import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { duelKeys, type MyDuelsResponse } from '@/entities/duel';
import { sessionKeys, type SessionUser } from '@/entities/session';
import { DUEL_PAGE_SIZE_DEFAULT } from '@/shared/config';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { DuelView } from './index';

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

describe('views/duel', () => {
  it('renders create card and my duels list for signed-in users', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), signedInUser);
    client.setQueryData<MyDuelsResponse>(duelKeys.mineList(1, DUEL_PAGE_SIZE_DEFAULT), {
      items: [],
      total: 0,
      page: 1,
      size: DUEL_PAGE_SIZE_DEFAULT,
    });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <DuelView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.duel.title }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: uzMessages.duel.createButton })).toBeInTheDocument();
    expect(screen.getByText(uzMessages.duel.myDuelsTitle)).toBeInTheDocument();
  });

  it('shows legacy expiration notice with create button when isLegacy is true', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), signedInUser);
    client.setQueryData<MyDuelsResponse>(duelKeys.mineList(1, DUEL_PAGE_SIZE_DEFAULT), {
      items: [],
      total: 0,
      page: 1,
      size: DUEL_PAGE_SIZE_DEFAULT,
    });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <DuelView isLegacy />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.duel.legacyTitle)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: uzMessages.duel.createNewDuel })).toBeInTheDocument();
  });
});
