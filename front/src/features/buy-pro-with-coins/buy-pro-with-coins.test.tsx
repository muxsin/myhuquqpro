import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionKeys } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { BuyProWithCoinsCard, BuyProWithCoinsResponseSchema } from './index';

const { toastSuccessMock, toastErrorMock } = vi.hoisted(() => ({
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: toastSuccessMock,
    error: toastErrorMock,
  },
}));

function renderCard(client: QueryClient, coins: number, onPurchased?: () => void) {
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <BuyProWithCoinsCard coins={coins} onPurchased={onPurchased} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('features/buy-pro-with-coins', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    toastSuccessMock.mockReset();
    toastErrorMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('validates BuyProWithCoinsResponseSchema', () => {
    expect(
      BuyProWithCoinsResponseSchema.parse({
        proUntil: '2027-01-01T00:00:00.000Z',
        coins: 0,
        days: 30,
      }),
    ).toEqual({
      proUntil: '2027-01-01T00:00:00.000Z',
      coins: 0,
      days: 30,
    });
    expect(() =>
      BuyProWithCoinsResponseSchema.parse({ proUntil: null, coins: -1, days: 30 }),
    ).toThrow();
  });

  it('disables purchase button and shows explicit reason when coins < 5000', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });

    renderCard(client, 4_999);

    const button = screen.getByRole('button', { name: /5\s000 coin evaziga ochish/ });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Kamida 5 000 coin kerak. Hozir: 4 999.')).toBeInTheDocument();

    await user.click(button);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('opens ConfirmDialog, reuses requestId on retry, resets on success, and invalidates session', async () => {
    const user = userEvent.setup();
    const onPurchased = vi.fn();
    const sentRequestIds: string[] = [];

    let attemptNumber = 0;
    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      const parsedBody = JSON.parse(String(init?.body)) as { requestId: string };
      sentRequestIds.push(parsedBody.requestId);
      attemptNumber += 1;

      if (attemptNumber === 1) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ error: { code: 'NOT_ENOUGH_COINS', message: 'Not enough' } }),
            { status: 409 },
          ),
        );
      }

      return Promise.resolve(
        new Response(
          JSON.stringify({
            proUntil: '2027-02-01T00:00:00.000Z',
            coins: 1_000,
            days: 30,
          }),
          { status: 200 },
        ),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');

    renderCard(client, 10_000, onPurchased);

    await user.click(screen.getByRole('button', { name: /5\s000 coin evaziga ochish/ }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('5 000 coin evaziga 30 kun PRO');

    await user.click(screen.getByRole('button', { name: uzMessages.pro.coinBuyConfirmAction }));
    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(
        'Coin yetarli emas. Kamida 5\u2009000 coin kerak.',
      ),
    );
    expect(screen.getByRole('alertdialog')).toBeVisible();

    await user.click(screen.getByRole('button', { name: uzMessages.pro.coinBuyConfirmAction }));
    await waitFor(() => expect(onPurchased).toHaveBeenCalledOnce());
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: sessionKeys.me() });
    expect(toastSuccessMock).toHaveBeenCalledWith('PRO 30 kunga uzaytirildi.');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /5\s000 coin evaziga ochish/ }));
    await screen.findByRole('alertdialog');
    await user.click(screen.getByRole('button', { name: uzMessages.pro.coinBuyConfirmAction }));
    await waitFor(() => expect(onPurchased).toHaveBeenCalledTimes(2));

    expect(sentRequestIds).toHaveLength(3);
    expect(sentRequestIds[0]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(sentRequestIds[1]).toBe(sentRequestIds[0]);
    expect(sentRequestIds[2]).not.toBe(sentRequestIds[0]);
  });
});
