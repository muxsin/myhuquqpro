import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { toast } from '@/shared/ui';
import { CopyLinkButton } from './index';

describe('features/copy-link', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('copies canonical URL to clipboard and shows success toast', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const successSpy = vi.spyOn(toast, 'success').mockImplementation(() => '');

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <CopyLinkButton url="https://myhuquqpro.uz/maqolalar/konstitutsiya" />
      </NextIntlClientProvider>,
    );

    const button = screen.getByRole('button', { name: uzMessages.articles.copyLink });
    await user.click(button);

    expect(writeText).toHaveBeenCalledWith('https://myhuquqpro.uz/maqolalar/konstitutsiya');
    await waitFor(() => expect(successSpy).toHaveBeenCalledWith(uzMessages.articles.linkCopied));
    expect(
      screen.getByRole('button', { name: uzMessages.articles.linkCopied }),
    ).toBeInTheDocument();
  });

  it('shows error toast when clipboard fails', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    const errorSpy = vi.spyOn(toast, 'error').mockImplementation(() => '');

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <CopyLinkButton url="https://myhuquqpro.uz/maqolalar/konstitutsiya" />
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.articles.copyLink }));
    await waitFor(() => expect(errorSpy).toHaveBeenCalledWith(uzMessages.articles.copyFailed));
  });
});
