import type * as NextIntlModule from 'next-intl';
import type * as NextNavigationModule from 'next/navigation';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const setRequestLocaleMock = vi.fn();
const notFoundMock = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});

vi.mock('next/font/google', () => ({
  Geologica: () => ({
    variable: '--font-geologica',
    className: 'geologica-font',
  }),
}));

vi.mock('next-intl', async () => {
  const actual = await vi.importActual<typeof NextIntlModule>('next-intl');
  return {
    ...actual,
    NextIntlClientProvider: ({ children }: Readonly<{ children: ReactNode }>) => <>{children}</>,
  };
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

vi.mock('@/widgets/site-header', () => ({
  SiteHeader: () => <header data-testid="site-header" />,
}));

vi.mock('@/widgets/site-footer', () => ({
  SiteFooter: () => <footer data-testid="site-footer" />,
}));

vi.mock('@/widgets/mobile-tab-bar', () => ({
  MobileTabBar: () => <nav data-testid="mobile-tab-bar" />,
}));

const { default: LocaleLayout, generateStaticParams } = await import('./layout');

describe('LocaleLayout', () => {
  it('generates static params for uz, ru, en', () => {
    expect(generateStaticParams()).toEqual([{ locale: 'uz' }, { locale: 'ru' }, { locale: 'en' }]);
  });

  it('renders html with requested locale lang, geologica variable, and shell regions', async () => {
    const element = await LocaleLayout({
      children: <p>Content</p>,
      params: Promise.resolve({ locale: 'ru' }),
    });
    const html = renderToStaticMarkup(element);

    expect(setRequestLocaleMock).toHaveBeenCalledWith('ru');
    expect(html).toContain('lang="ru"');
    expect(html).toContain('--font-geologica');
    expect(html).toContain('data-testid="site-header"');
    expect(html).toContain('data-testid="site-footer"');
    expect(html).toContain('data-testid="mobile-tab-bar"');
    expect(html).toContain('Content');
  });

  it('calls notFound for an unsupported locale', async () => {
    await expect(
      LocaleLayout({
        children: <p>Content</p>,
        params: Promise.resolve({ locale: 'de' }),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
    expect(notFoundMock).toHaveBeenCalledOnce();
  });
});
