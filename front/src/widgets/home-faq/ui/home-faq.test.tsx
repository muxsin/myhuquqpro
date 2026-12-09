import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import { CONTACTS } from '@/shared/config';
import enMessages from '@/shared/i18n/messages/en.json';
import ruMessages from '@/shared/i18n/messages/ru.json';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { buildFaqJsonLd } from '../lib/build-faq-json-ld';
import { HomeFaq } from './home-faq';

describe('HomeFaq', () => {
  it('renders exactly 4 FAQ items and FAQPage JSON-LD with 4 Question entries', () => {
    const { container } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <HomeFaq />
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 2, name: uzMessages.homeFaq.title }),
    ).toBeInTheDocument();

    const details = container.querySelectorAll('details');
    expect(details).toHaveLength(4);
    expect(screen.getByText(uzMessages.homeFaq.q1)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.homeFaq.q2)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.homeFaq.q3)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.homeFaq.q4)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(CONTACTS.telegramHandle))).toBeInTheDocument();

    const script = container.querySelector('script[type="application/ld+json"]');
    expect(script).not.toBeNull();
    const parsed = JSON.parse(script?.textContent ?? '{}') as {
      '@type': string;
      mainEntity: {
        '@type': string;
        name: string;
        acceptedAnswer: { '@type': string; text: string };
      }[];
    };
    expect(parsed['@type']).toBe('FAQPage');
    expect(parsed.mainEntity).toHaveLength(4);
    for (const entry of parsed.mainEntity) {
      expect(entry['@type']).toBe('Question');
      expect(entry.acceptedAnswer['@type']).toBe('Answer');
    }
  });

  it('renders Russian and English copy', () => {
    const { rerender } = render(
      <NextIntlClientProvider locale="ru" messages={ruMessages}>
        <HomeFaq />
      </NextIntlClientProvider>,
    );
    expect(
      screen.getByRole('heading', { level: 2, name: ruMessages.homeFaq.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(ruMessages.homeFaq.q1)).toBeInTheDocument();

    rerender(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <HomeFaq />
      </NextIntlClientProvider>,
    );
    expect(
      screen.getByRole('heading', { level: 2, name: enMessages.homeFaq.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(enMessages.homeFaq.q1)).toBeInTheDocument();
  });

  it('builds valid schema.org FAQPage payload', () => {
    const payload = buildFaqJsonLd([{ question: 'Q?', answer: 'A.' }]);
    expect(payload).toEqual({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'Q?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'A.',
          },
        },
      ],
    });
  });
});
