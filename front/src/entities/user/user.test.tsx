import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import { CONTACTS } from '@/shared/config';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { CoinBalance, isPro, ProLock, RankBadge } from './index';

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
});
