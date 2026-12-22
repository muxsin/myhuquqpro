import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import LocaleNotFoundPage from './not-found';

describe('LocaleNotFoundPage', () => {
  it('renders not-found message and home link', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <LocaleNotFoundPage />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Sahifa topilmadi' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bosh sahifaga qaytish' })).toHaveAttribute(
      'href',
      '/',
    );
  });
});
