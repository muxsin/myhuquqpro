import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type * as NextNavigationModule from 'next/navigation';
import { describe, expect, it, vi } from 'vitest';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { SiteHeader } from './site-header';

const { replaceMock, usePathnameMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  usePathnameMock: vi.fn(() => '/testlar'),
}));

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return {
    ...actual,
    useSearchParams: () => new URLSearchParams(),
  };
});

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    usePathname: usePathnameMock,
    useRouter: () => ({ replace: replaceMock }),
  };
});

describe('SiteHeader', () => {
  it('renders navigation, highlights active route, and opens More dropdown', async () => {
    const user = userEvent.setup();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <SiteHeader />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('link', { name: 'MyHuquqPro' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Testlar' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Kirish' })).toHaveAttribute('href', '/kirish');

    await user.click(screen.getByRole('button', { name: 'Koʻproq' }));
    expect(await screen.findByRole('menuitem', { name: 'Cheatsheet' })).toBeVisible();
    expect(screen.getByRole('menuitem', { name: 'Legal English' })).toBeVisible();
    expect(screen.getByRole('menuitem', { name: 'Maslahat' })).toBeVisible();
    expect(screen.getByRole('menuitem', { name: 'Doʻkon' })).toBeVisible();
  });

  it('opens and closes mobile navigation sheet', async () => {
    const user = userEvent.setup();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <SiteHeader />
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Menyuni ochish' }));
    expect(await screen.findByRole('dialog')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Yopish' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
