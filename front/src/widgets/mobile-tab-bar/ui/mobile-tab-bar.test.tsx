import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { MobileTabBar } from './mobile-tab-bar';

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    usePathname: () => '/maqolalar/konstitutsiya',
  };
});

describe('MobileTabBar', () => {
  it('renders 5 items and marks active section', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <MobileTabBar />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('link', { name: 'Bosh sahifa' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Testlar' })).toHaveAttribute('href', '/testlar');
    expect(screen.getByRole('link', { name: 'Maqolalar' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Doʻkon' })).toHaveAttribute('href', '/dokon');
    expect(screen.getByRole('link', { name: 'Profil' })).toHaveAttribute('href', '/profil');
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Bosh sahifa',
      'Testlar',
      'Maqolalar',
      'Doʻkon',
      'Profil',
    ]);
  });
});
