import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ShareDuelBox } from './index';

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

describe('features/share-duel', () => {
  beforeEach(() => {
    toastSuccessMock.mockReset();
    toastErrorMock.mockReset();
  });

  it('renders read-only duel URL, copy button, and Telegram share link', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <ShareDuelBox slug="Abc1234567" />
      </NextIntlClientProvider>,
    );

    const input = screen.getByLabelText(uzMessages.duel.shareLinkLabel) as HTMLInputElement;
    expect(input).toHaveAttribute('readonly');
    expect(input.value).toBe(`${window.location.origin}/duel/Abc1234567`);

    const telegramLink = screen.getByRole('link', { name: uzMessages.duel.shareTelegram });
    expect(telegramLink).toHaveAttribute(
      'href',
      expect.stringContaining('https://t.me/share/url?url='),
    );
    expect(telegramLink).toHaveAttribute('target', '_blank');

    await user.click(screen.getByRole('button', { name: uzMessages.duel.copyLink }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(input.value));
    expect(toastSuccessMock).toHaveBeenCalledWith(uzMessages.duel.linkCopied);
    expect(screen.getByRole('button', { name: uzMessages.duel.linkCopied })).toBeInTheDocument();
  });
});
