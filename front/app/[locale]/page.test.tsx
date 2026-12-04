import { render, screen } from '@testing-library/react';
import type * as NextNavigationModule from 'next/navigation';
import { describe, expect, it, vi } from 'vitest';
import enMessages from '@/shared/i18n/messages/en.json';
import ruMessages from '@/shared/i18n/messages/ru.json';
import uzMessages from '@/shared/i18n/messages/uz.json';

const MESSAGES_BY_LOCALE = {
  uz: uzMessages,
  ru: ruMessages,
  en: enMessages,
} as const;

let activeLocale: keyof typeof MESSAGES_BY_LOCALE = 'uz';
const notFoundMock = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});

vi.mock('next-intl/server', () => ({
  setRequestLocale: (locale: keyof typeof MESSAGES_BY_LOCALE) => {
    activeLocale = locale;
  },
  getTranslations: async (namespace: 'home') => {
    const group = MESSAGES_BY_LOCALE[activeLocale][namespace];
    return (key: keyof typeof group) => group[key];
  },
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
  it('renders Uzbek copy by default', async () => {
    render(await LocaleHomePage({ params: Promise.resolve({ locale: 'uz' }) }));

    expect(screen.getByRole('heading', { level: 1, name: 'MyHuquqPro' })).toBeInTheDocument();
    expect(screen.getByText(uzMessages.home.subtitle)).toBeInTheDocument();
  });

  it('renders Russian and English copy', async () => {
    const { rerender } = render(
      await LocaleHomePage({ params: Promise.resolve({ locale: 'ru' }) }),
    );
    expect(screen.getByText(ruMessages.home.subtitle)).toBeInTheDocument();

    rerender(await LocaleHomePage({ params: Promise.resolve({ locale: 'en' }) }));
    expect(screen.getByText(enMessages.home.subtitle)).toBeInTheDocument();
  });

  it('calls notFound for an unsupported locale', async () => {
    await expect(LocaleHomePage({ params: Promise.resolve({ locale: 'fr' }) })).rejects.toThrow(
      'NEXT_NOT_FOUND',
    );
    expect(notFoundMock).toHaveBeenCalledOnce();
  });
});
