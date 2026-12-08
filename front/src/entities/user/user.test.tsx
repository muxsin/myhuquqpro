import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CONTACTS, ROUTES } from '@/shared/config';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { CoinBalance, isPro, ProBadge, ProLock, ProSubscriptionTile, RankBadge } from './index';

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

describe('entities/user', () => {
  it('CoinBalance formats coins with thin-space thousands and tabular-nums', () => {
    render(<CoinBalance coins={1240} label="Tangalar: 1 240" variant="soft" size="sm" />);

    const balance = screen.getByLabelText('Tangalar: 1 240');
    expect(balance).toHaveTextContent('1 240');
    expect(balance).toHaveClass('tabular-nums');
  });

  it('RankBadge renders icon and rank label cleanly', () => {
    const { container, rerender } = render(<RankBadge icon="scale" label="Huquqshunos" />);
    expect(screen.getByText('Huquqshunos')).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');

    rerender(<RankBadge icon="missing-icon" label="Talaba" variant="neutral" size="sm" />);
    expect(screen.getByText('Talaba')).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('evaluates isPro for admin, active proUntil, expired proUntil, and null', () => {
    const nowMs = new Date('2026-12-05T12:00:00.000Z').getTime();

    expect(isPro(null, nowMs)).toBe(false);
    expect(isPro(undefined, nowMs)).toBe(false);
    expect(isPro({ role: 'user', proUntil: null }, nowMs)).toBe(false);
    expect(isPro({ role: 'user', proUntil: '2026-12-05T11:59:59.000Z' }, nowMs)).toBe(false);
    expect(isPro({ role: 'user', proUntil: '2026-12-05T12:00:00.000Z' }, nowMs)).toBe(false);
    expect(isPro({ role: 'user', proUntil: '2026-12-05T12:00:01.000Z' }, nowMs)).toBe(true);
    expect(isPro({ role: 'admin', proUntil: null }, nowMs)).toBe(true);
  });

  it('ProLock renders lock badge, reason, and opens dialog with PRO benefits and Telegram contact', async () => {
    const user = userEvent.setup();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <ProLock reason="Imtihon uchun PRO obuna kerak." />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.pro.badge)).toBeInTheDocument();
    expect(screen.getByText('Imtihon uchun PRO obuna kerak.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: uzMessages.pro.unlockButton }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(uzMessages.pro.benefits.exam)).toBeInTheDocument();
    const telegramLink = screen.getByRole('link', { name: /@Nodirbek_Jalilov/ });
    expect(telegramLink).toHaveAttribute('href', CONTACTS.telegramUrl);
  });

  it('ProLock supports controlled open/onOpenChange and custom offerContent', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <ProLock
          open={true}
          onOpenChange={onOpenChange}
          offerContent={<button type="button">Custom offer</button>}
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Custom offer' })).toBeInTheDocument();
    expect(screen.queryByText(uzMessages.pro.benefits.exam)).not.toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: uzMessages.common.close })[0]!);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('ProBadge renders PRO when active and Bepul when inactive', () => {
    const { rerender } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <ProBadge active={true} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('PRO')).toHaveClass('bg-accent-soft', 'text-accent-soft-foreground');

    rerender(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <ProBadge active={false} size="sm" />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('Bepul')).toHaveClass('bg-secondary', 'text-secondary-foreground');
  });

  it('ProSubscriptionTile renders formatted end date, admin active, or free status linking to /pro', () => {
    const { rerender } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <ProSubscriptionTile role="user" proUntil="2099-12-31T10:00:00.000Z" />
      </NextIntlClientProvider>,
    );

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', ROUTES.pro);
    expect(screen.getByText(uzMessages.profile.subscriptionLabel)).toBeInTheDocument();
    expect(screen.getByText('PRO faol · 31.12.2099 gacha')).toBeInTheDocument();

    rerender(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <ProSubscriptionTile role="admin" proUntil={null} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText('PRO faol')).toBeInTheDocument();

    rerender(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <ProSubscriptionTile role="user" proUntil="2020-01-01T00:00:00.000Z" />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText('Bepul')).toBeInTheDocument();
  });
});
