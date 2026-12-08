import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionKeys, type SessionUser } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import { CONTACTS, ROUTES } from '@/shared/config';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ProOffer, RedeemProResponseSchema } from './index';

const { toastSuccessMock } = vi.hoisted(() => ({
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
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

const sampleUser: SessionUser = {
  id: 'u-1',
  email: 'user@example.com',
  name: 'Ali',
  role: 'user',
  isOwner: false,
  locale: 'uz',
  proUntil: null,
  coins: 100,
  xp: 50,
  rank: {
    key: 'talaba',
    label: 'Talaba',
    icon: 'book-open',
    minXp: 0,
    nextMinXp: 100,
    nextLabel: 'Yurist',
  },
  attemptsCount: 0,
  bestPercent: null,
  bestGrade: null,
};

function renderOffer(client: QueryClient, onRedeemed?: () => void) {
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <ProOffer onRedeemed={onRedeemed} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('features/redeem-pro-code', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    toastSuccessMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('validates RedeemProResponseSchema', () => {
    expect(
      RedeemProResponseSchema.parse({ proUntil: '2027-01-01T00:00:00.000Z', days: 30 }),
    ).toEqual({
      proUntil: '2027-01-01T00:00:00.000Z',
      days: 30,
    });
    expect(() => RedeemProResponseSchema.parse({ proUntil: '2027-01-01', days: 0 })).toThrow();
  });

  it('renders benefits, guest sign-in CTA, and Telegram contact when signed out', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);

    renderOffer(client);

    expect(screen.getByText(uzMessages.pro.benefits.exam)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.pro.guestTitle)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uzMessages.pro.guestAction })).toHaveAttribute(
      'href',
      ROUTES.login,
    );
    expect(screen.queryByLabelText(uzMessages.pro.codeLabel)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /@Nodirbek_Jalilov/ })).toHaveAttribute(
      'href',
      CONTACTS.telegramUrl,
    );
  });

  it('validates empty code, maps API errors, and redeems a valid code with session invalidation', async () => {
    const user = userEvent.setup();
    const onRedeemed = vi.fn();

    let callIndex = 0;
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/pro/redeem')) {
        callIndex += 1;
        if (callIndex === 1) {
          return Promise.resolve(
            new Response(
              JSON.stringify({ error: { code: 'PRO_CODE_INVALID', message: 'Invalid' } }),
              { status: 422 },
            ),
          );
        }
        if (callIndex === 2) {
          return Promise.resolve(
            new Response(
              JSON.stringify({ error: { code: 'PRO_CODE_ALREADY_USED', message: 'Used' } }),
              { status: 409 },
            ),
          );
        }
        if (callIndex === 3) {
          return Promise.resolve(
            new Response(
              JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Slow down' } }),
              { status: 429 },
            ),
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify({ proUntil: '2027-01-10T00:00:00.000Z', days: 30 }), {
            status: 200,
          }),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ ...sampleUser, proUntil: '2027-01-10T00:00:00.000Z' }), {
          status: 200,
        }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), sampleUser);
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');

    renderOffer(client, onRedeemed);

    await user.click(screen.getByRole('button', { name: uzMessages.pro.activateButton }));
    expect(screen.getByText(uzMessages.pro.errors.codeRequired)).toBeInTheDocument();

    const codeInput = screen.getByLabelText(uzMessages.pro.codeLabel);
    await user.type(codeInput, 'ABCD-EFGH-JKLM');
    await user.click(screen.getByRole('button', { name: uzMessages.pro.activateButton }));
    expect(await screen.findByText(uzMessages.pro.errors.codeInvalid)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: uzMessages.pro.activateButton }));
    expect(await screen.findByText(uzMessages.pro.errors.codeAlreadyUsed)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: uzMessages.pro.activateButton }));
    expect(await screen.findByText(uzMessages.pro.errors.rateLimited)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: uzMessages.pro.activateButton }));
    await waitFor(() => expect(onRedeemed).toHaveBeenCalledOnce());

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: sessionKeys.me() });
    expect(toastSuccessMock).toHaveBeenCalledWith('PRO 30 kunga faollashtirildi.');
    expect(codeInput).toHaveValue('');
  });
});
