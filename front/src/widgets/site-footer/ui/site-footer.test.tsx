import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONTACTS, OFFICIAL_SOURCES, ROUTES } from '@/shared/config';
import enMessages from '@/shared/i18n/messages/en.json';
import ruMessages from '@/shared/i18n/messages/ru.json';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { toast } from '@/shared/ui';
import { SiteFooter } from './site-footer';

describe('SiteFooter', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders official sources strip, legal consultant role, sections, contacts, donate card, and dev link in uz', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <SiteFooter />
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 2, name: uzMessages.footer.sourcesTitle }),
    ).toBeInTheDocument();

    for (const source of OFFICIAL_SOURCES) {
      const link = screen.getByRole('link', { name: source.label });
      expect(link).toHaveAttribute('href', source.url);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }

    expect(screen.getByText(`Huquqiy maslahatchi: ${CONTACTS.lawyerName}`)).toBeInTheDocument();
    expect(screen.queryByText(/Loyiha rahbari/i)).not.toBeInTheDocument();

    expect(
      screen.getByRole('heading', { level: 2, name: uzMessages.footer.sectionsTitle }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uzMessages.nav.exam })).toHaveAttribute(
      'href',
      ROUTES.exam,
    );
    expect(screen.getByRole('link', { name: uzMessages.nav.shop })).toHaveAttribute(
      'href',
      ROUTES.shop,
    );
    expect(screen.getByRole('link', { name: uzMessages.nav.tests })).toHaveAttribute(
      'href',
      ROUTES.tests,
    );
    expect(screen.getByRole('link', { name: uzMessages.nav.course })).toHaveAttribute(
      'href',
      ROUTES.course,
    );
    expect(screen.getByRole('link', { name: uzMessages.nav.articles })).toHaveAttribute(
      'href',
      ROUTES.articles,
    );
    expect(screen.getByRole('link', { name: uzMessages.nav.consulting })).toHaveAttribute(
      'href',
      ROUTES.consulting,
    );
    expect(screen.getByRole('link', { name: uzMessages.footer.pro })).toHaveAttribute(
      'href',
      ROUTES.pro,
    );

    expect(
      screen.getByRole('heading', { level: 2, name: uzMessages.footer.supportTitle }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: CONTACTS.phoneDisplay })).toHaveAttribute(
      'href',
      CONTACTS.phoneHref,
    );
    expect(screen.getByRole('link', { name: CONTACTS.email })).toHaveAttribute(
      'href',
      CONTACTS.emailHref,
    );
    expect(
      screen.getByRole('link', { name: `Telegram: ${CONTACTS.telegramHandle}` }),
    ).toHaveAttribute('href', CONTACTS.telegramUrl);
    expect(
      screen.getByRole('link', { name: `Instagram: ${CONTACTS.instagramHandle}` }),
    ).toHaveAttribute('href', CONTACTS.instagramUrl);

    expect(
      screen.getByRole('heading', { level: 2, name: uzMessages.footer.donateTitle }),
    ).toBeInTheDocument();
    expect(screen.getByText(CONTACTS.cardNumber)).toBeInTheDocument();
    expect(screen.getByText(`Karta egasi: ${CONTACTS.cardOwner}`)).toBeInTheDocument();

    expect(screen.getByRole('link', { name: uzMessages.common.developedBy })).toHaveAttribute(
      'href',
      ROUTES.dev,
    );
  });

  it('copies card number and shows toast feedback', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const successSpy = vi.spyOn(toast, 'success').mockImplementation(() => '');

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <SiteFooter />
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.footer.copyCard }));

    expect(writeText).toHaveBeenCalledWith(CONTACTS.cardNumber);
    await waitFor(() => expect(successSpy).toHaveBeenCalledWith(uzMessages.footer.cardCopied));
    expect(
      screen.getByRole('button', { name: uzMessages.footer.cardCopiedButton }),
    ).toBeInTheDocument();
  });

  it('shows error toast when copying card number fails', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    const errorSpy = vi.spyOn(toast, 'error').mockImplementation(() => '');

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <SiteFooter />
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.footer.copyCard }));
    await waitFor(() => expect(errorSpy).toHaveBeenCalledWith(uzMessages.footer.cardCopyFailed));
  });

  it('renders Russian and English copy', () => {
    const { rerender } = render(
      <NextIntlClientProvider locale="ru" messages={ruMessages}>
        <SiteFooter />
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 2, name: ruMessages.footer.sourcesTitle }),
    ).toBeInTheDocument();
    expect(screen.getByText(`Юридический консультант: ${CONTACTS.lawyerName}`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: ruMessages.common.developedBy })).toHaveAttribute(
      'href',
      `/ru${ROUTES.dev}`,
    );

    rerender(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <SiteFooter />
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 2, name: enMessages.footer.sourcesTitle }),
    ).toBeInTheDocument();
    expect(screen.getByText(`Legal consultant: ${CONTACTS.lawyerName}`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: enMessages.common.developedBy })).toHaveAttribute(
      'href',
      `/en${ROUTES.dev}`,
    );
  });
});
