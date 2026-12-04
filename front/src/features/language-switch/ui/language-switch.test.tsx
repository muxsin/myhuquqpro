import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type * as NextNavigationModule from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { LanguageSwitch } from './language-switch';

const { replaceMock, usePathnameMock, useSearchParamsMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  usePathnameMock: vi.fn(() => '/testlar'),
  useSearchParamsMock: vi.fn(() => new URLSearchParams('page=2&q=huquq')),
}));

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return {
    ...actual,
    useSearchParams: useSearchParamsMock,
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

describe('LanguageSwitch', () => {
  beforeEach(() => {
    replaceMock.mockReset();
  });

  it('marks active locale and switches locale while keeping pathname and query', async () => {
    const user = userEvent.setup();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <LanguageSwitch />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('radio', { name: 'UZ' })).toHaveAttribute('aria-checked', 'true');

    await user.click(screen.getByRole('radio', { name: 'RU' }));
    expect(replaceMock).toHaveBeenCalledWith('/testlar?page=2&q=huquq', { locale: 'ru' });
  });
});
