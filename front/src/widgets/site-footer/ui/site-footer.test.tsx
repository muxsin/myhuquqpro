import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import enMessages from '@/shared/i18n/messages/en.json';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { SiteFooter } from './site-footer';

describe('SiteFooter', () => {
  it('renders sections, support contacts, and dev link', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <SiteFooter />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('link', { name: 'Telegram: @Nodirbek_Jalilov' })).toHaveAttribute(
      'href',
      'https://t.me/Nodirbek_Jalilov',
    );
    expect(screen.getByRole('link', { name: '+998 99 514 71 48' })).toHaveAttribute(
      'href',
      'tel:+998995147148',
    );
    expect(screen.getByRole('link', { name: 'jnbek93@gmail.com' })).toHaveAttribute(
      'href',
      'mailto:jnbek93@gmail.com',
    );
    expect(
      screen.getByRole('link', { name: 'Muxsinjon tomonidan ishlab chiqilgan' }),
    ).toHaveAttribute('href', '/dev');
  });

  it('renders English copy for Developed by Muxsinjon', () => {
    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <SiteFooter />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('link', { name: 'Developed by Muxsinjon' })).toHaveAttribute(
      'href',
      '/en/dev',
    );
  });
});
