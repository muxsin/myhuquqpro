import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { JoinDuelButton } from './index';

const { pushMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ push: pushMock, replace: vi.fn() }),
  };
});

describe('features/join-duel', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    pushMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('joins a duel and navigates to /test/[attemptId]', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            slug: 'Abc1234567',
            attemptId: '44444444-4444-4444-8444-444444444444',
          }),
          { status: 200 },
        ),
      ),
    );

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <JoinDuelButton slug="Abc1234567" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.duel.acceptChallenge }));

    await waitFor(() =>
      expect(pushMock).toHaveBeenCalledWith('/test/44444444-4444-4444-8444-444444444444'),
    );
  });

  it('shows localized messages for 403, 409, and 410 errors', async () => {
    const user = userEvent.setup();
    let status = 403;
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(
            new Response(JSON.stringify({ error: { code: 'ERR', message: 'Denied' } }), { status }),
          ),
        ),
    );

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <JoinDuelButton slug="Abc1234567" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const btn = screen.getByRole('button', { name: uzMessages.duel.acceptChallenge });
    await user.click(btn);
    expect(await screen.findByText(uzMessages.duel.errors.creatorCannotJoin)).toBeInTheDocument();

    status = 409;
    await user.click(btn);
    expect(await screen.findByText(uzMessages.duel.errors.cannotJoinNow)).toBeInTheDocument();

    status = 410;
    await user.click(btn);
    expect(await screen.findByText(uzMessages.duel.errors.expired)).toBeInTheDocument();

    status = 503;
    await user.click(btn);
    expect(await screen.findByText(uzMessages.duel.errors.liveUnavailable)).toBeInTheDocument();
  });

  it('stays on /duel/[slug] and refetches duel when live join returns attemptId null', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            slug: 'LiveSlug12',
            attemptId: null,
          }),
          { status: 200 },
        ),
      ),
    );

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const refetchSpy = vi.spyOn(client, 'refetchQueries');

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <JoinDuelButton slug="LiveSlug12" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.duel.acceptChallenge }));

    await waitFor(() => expect(refetchSpy).toHaveBeenCalled());
    expect(pushMock).not.toHaveBeenCalled();
  });
});
