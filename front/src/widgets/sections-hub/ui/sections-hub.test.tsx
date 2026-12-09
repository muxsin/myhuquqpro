import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import { ROUTES } from '@/shared/config';
import enMessages from '@/shared/i18n/messages/en.json';
import ruMessages from '@/shared/i18n/messages/ru.json';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { SectionsHub } from './sections-hub';

describe('SectionsHub', () => {
  it('renders links to all 10 platform sections in uz', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <SectionsHub />
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 2, name: uzMessages.sectionsHub.title }),
    ).toBeInTheDocument();

    const expectedLinks: readonly [string, string][] = [
      [uzMessages.nav.course, ROUTES.course],
      [uzMessages.nav.duel, ROUTES.duel],
      [uzMessages.nav.legalEnglish, ROUTES.legalEnglish],
      [uzMessages.nav.shop, ROUTES.shop],
      [uzMessages.nav.consulting, ROUTES.consulting],
      [uzMessages.nav.articles, ROUTES.articles],
      [uzMessages.nav.cheatsheet, ROUTES.cheatsheet],
      [uzMessages.nav.videos, ROUTES.videos],
      [uzMessages.nav.audio, ROUTES.audio],
      [uzMessages.sectionsHub.items.mistakesTitle, ROUTES.profileMistakes],
    ];

    for (const [label, href] of expectedLinks) {
      const link = screen.getByRole('link', { name: new RegExp(label) });
      expect(link).toHaveAttribute('href', href);
    }
  });

  it('renders Russian and English titles', () => {
    const { rerender } = render(
      <NextIntlClientProvider locale="ru" messages={ruMessages}>
        <SectionsHub />
      </NextIntlClientProvider>,
    );
    expect(
      screen.getByRole('heading', { level: 2, name: ruMessages.sectionsHub.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: new RegExp(ruMessages.sectionsHub.items.mistakesTitle) }),
    ).toHaveAttribute('href', `/ru${ROUTES.profileMistakes}`);

    rerender(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <SectionsHub />
      </NextIntlClientProvider>,
    );
    expect(
      screen.getByRole('heading', { level: 2, name: enMessages.sectionsHub.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: new RegExp(enMessages.sectionsHub.items.mistakesTitle) }),
    ).toHaveAttribute('href', `/en${ROUTES.profileMistakes}`);
  });
});
