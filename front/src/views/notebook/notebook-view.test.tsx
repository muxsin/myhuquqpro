import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notebookKeys } from '@/entities/attempt';
import { sessionKeys, type SessionUser } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { NotebookView } from './index';

const { replaceMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    usePathname: () => '/profil/xatolar',
    useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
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

describe('views/notebook', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    replaceMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('redirects guests via RequireAuth', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <NotebookView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/kirish'));
  });

  it('renders NotebookList for signed-in users and syncs ?tab= on change', async () => {
    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), signedInUser);
    client.setQueryData(notebookKeys.tab('saved'), { items: [], counts: { wrong: 2, saved: 0 } });
    client.setQueryData(notebookKeys.tab('wrong'), { items: [], counts: { wrong: 2, saved: 0 } });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <NotebookView initialTab="saved" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.testsViews.notebook.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(uzMessages.practice.notebookSavedEmpty)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Xato qilinganlar/ }));
    expect(replaceMock).toHaveBeenCalledWith('/profil/xatolar?tab=wrong');
  });
});
