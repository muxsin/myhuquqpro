import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShopItem } from '@/entities/shop-item';
import { CONTACTS } from '@/shared/config';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { buildOrderText, buildTelegramOrderUrl, OrderDialog } from './index';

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

const sampleItem: ShopItem = {
  id: 'sp1',
  category: 'Test bazasi',
  title: { uz: 'Milliy Sertifikat 800+ savollar bazasi' },
  description: { uz: 'PDF va DOCX formatda' },
  priceUzs: 49_000,
  position: 1,
};

describe('features/order-shop-item', () => {
  beforeEach(() => {
    toastSuccessMock.mockReset();
    toastErrorMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds order text and Telegram URL with encoded query param', () => {
    const text = buildOrderText({
      title: 'Test kitob',
      price: '49 000 soʻm',
      greeting: 'Assalomu alaykum! Buyurtma',
    });
    expect(text).toBe('Assalomu alaykum! Buyurtma: Test kitob (49 000 soʻm)');

    const url = buildTelegramOrderUrl(text);
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe(CONTACTS.telegramUrl);
    expect(parsed.searchParams.get('text')).toBe(text);
  });

  it('renders spec/07 contacts and card, opens Telegram, copies order text, and shows toast', async () => {
    const user = userEvent.setup();
    const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const onOpenChange = vi.fn();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <OrderDialog item={sampleItem} open={true} onOpenChange={onOpenChange} />
      </NextIntlClientProvider>,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent(CONTACTS.phoneDisplay);
    expect(dialog).toHaveTextContent(CONTACTS.telegramHandle);
    expect(dialog).toHaveTextContent(CONTACTS.email);
    expect(dialog).toHaveTextContent(`${CONTACTS.cardNumber} (${CONTACTS.cardOwner})`);
    expect(dialog).toHaveTextContent('Milliy Sertifikat 800+ savollar bazasi');
    expect(dialog).toHaveTextContent('49 000 soʻm');

    await user.click(
      screen.getByRole('button', { name: uzMessages.shop.orderDialog.confirmButton }),
    );

    const expectedText =
      'Assalomu alaykum! Buyurtma: Milliy Sertifikat 800+ savollar bazasi (49\u2009000 soʻm)';
    const expectedUrl = buildTelegramOrderUrl(expectedText);

    await waitFor(() =>
      expect(openSpy).toHaveBeenCalledWith(expectedUrl, '_blank', 'noopener,noreferrer'),
    );
    expect(writeTextSpy).toHaveBeenCalledWith(expectedText);
    expect(toastSuccessMock).toHaveBeenCalledWith(
      'Buyurtma maʼlumoti nusxalandi: Milliy Sertifikat 800+ savollar bazasi',
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
