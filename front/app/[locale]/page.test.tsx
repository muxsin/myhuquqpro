import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type * as NextNavigationModule from 'next/navigation';
import { describe, expect, it, vi } from 'vitest';
import enMessages from '@/shared/i18n/messages/en.json';
import ruMessages from '@/shared/i18n/messages/ru.json';
import uzMessages from '@/shared/i18n/messages/uz.json';

const setRequestLocaleMock = vi.fn();
const notFoundMock = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
}));

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return {
    ...actual,
    notFound: notFoundMock,
  };
});

const { default: LocaleHomePage } = await import('./page');

describe('LocaleHomePage', () => {
  it('renders Uzbek home view with action links', async () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        {await LocaleHomePage({ params: Promise.resolve({ locale: 'uz' }) })}
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'MyHuquqPro' })).toBeInTheDocument();
    expect(screen.getByText(uzMessages.home.subtitle)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uzMessages.home.startTest })).toHaveAttribute(
      'href',
      '/testlar',
    );
  });

  it('renders Russian and English home views', async () => {
    const { rerender } = render(
      <NextIntlClientProvider locale="ru" messages={ruMessages}>
        {await LocaleHomePage({ params: Promise.resolve({ locale: 'ru' }) })}
      </NextIntlClientProvider>,
    );
    expect(screen.getByText(ruMessages.home.subtitle)).toBeInTheDocument();

    rerender(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        {await LocaleHomePage({ params: Promise.resolve({ locale: 'en' }) })}
      </NextIntlClientProvider>,
    );
    expect(screen.getByText(enMessages.home.subtitle)).toBeInTheDocument();
  });

  it('calls notFound for an unsupported locale', async () => {
    await expect(LocaleHomePage({ params: Promise.resolve({ locale: 'fr' }) })).rejects.toThrow(
      'NEXT_NOT_FOUND',
    );
    expect(notFoundMock).toHaveBeenCalledOnce();
  });
});
