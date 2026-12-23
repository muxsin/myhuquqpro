import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import { CONTACTS } from '@/shared/config';
import type * as I18nModule from '@/shared/i18n';
import enMessages from '@/shared/i18n/messages/en.json';
import ruMessages from '@/shared/i18n/messages/ru.json';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { HelpButton } from './help-button';

const { usePathnameMock } = vi.hoisted(() => ({
  usePathnameMock: vi.fn(() => '/'),
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    usePathname: usePathnameMock,
  };
});

describe('HelpButton', () => {
  it('renders fixed bottom-left Telegram support link on public pages', () => {
    usePathnameMock.mockReturnValue('/');

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <HelpButton />
      </NextIntlClientProvider>,
    );

    const link = screen.getByRole('link', { name: uzMessages.helpButton.label });
    expect(link).toHaveAttribute('href', CONTACTS.telegramUrl);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link).toHaveClass('fixed', 'bottom-20', 'left-4', 'z-30', 'md:bottom-6', 'md:left-6');
    expect(link).toHaveAttribute('aria-label', uzMessages.helpButton.label);
    expect(link).toHaveAttribute('title', uzMessages.helpButton.label);
  });

  it('renders Russian and English labels', () => {
    usePathnameMock.mockReturnValue('/testlar');

    const { rerender } = render(
      <NextIntlClientProvider locale="ru" messages={ruMessages}>
        <HelpButton />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole('link', { name: ruMessages.helpButton.label })).toHaveAttribute(
      'href',
      CONTACTS.telegramUrl,
    );

    rerender(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <HelpButton />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole('link', { name: enMessages.helpButton.label })).toHaveAttribute(
      'href',
      CONTACTS.telegramUrl,
    );
  });

  it('stays on the topic list, whose path only looks like a test attempt', () => {
    usePathnameMock.mockReturnValue('/testlar/konstitutsiya');

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <HelpButton />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('link', { name: uzMessages.helpButton.label })).toBeInTheDocument();
  });

  it.each(['/admin', '/admin/users', '/dev', '/dev/preview', '/test/attempt-1'])(
    'returns null on hidden route %s',
    (route) => {
      usePathnameMock.mockReturnValue(route);

      const { container } = render(
        <NextIntlClientProvider locale="uz" messages={uzMessages}>
          <HelpButton />
        </NextIntlClientProvider>,
      );

      expect(container).toBeEmptyDOMElement();
    },
  );
});
