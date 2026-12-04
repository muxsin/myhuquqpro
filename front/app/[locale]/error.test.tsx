import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import LocaleErrorPage from './error';

describe('LocaleErrorPage', () => {
  it('renders error alert and calls reset on retry', async () => {
    const user = userEvent.setup();
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const reset = vi.fn();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <LocaleErrorPage error={new Error('Boom')} reset={reset} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Xatolik yuz berdi');
    await user.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(reset).toHaveBeenCalledOnce();

    consoleErrorSpy.mockRestore();
  });
});
