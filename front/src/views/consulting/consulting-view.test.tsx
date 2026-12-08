import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConsultingResponse, LawsResponse } from '@/entities/law';
import { CONTACTS, LEX_UZ_URL } from '@/shared/config';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { serializeJsonLd } from '@/shared/lib';
import { buildConsultingJsonLd, ConsultingView } from './index';

const sampleConsulting: ConsultingResponse = {
  cases: [
    {
      id: 'case-1',
      position: 1,
      badge: { uz: 'Mehnat huquqi' },
      title: { uz: 'Ishga tiklash nizosi' },
      solution: { uz: 'Sud qarori bilan tiklandi.' },
    },
  ],
};

const sampleLaws: LawsResponse = {
  items: [
    {
      id: 'law-1',
      position: 1,
      number: 'OʻRQ-837',
      title: { uz: 'Oʻzbekiston Respublikasi Konstitutsiyasi' },
      url: LEX_UZ_URL,
    },
  ],
};

describe('views/consulting', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders lawyer contacts from CONTACTS, service points, cases, and laws with anchors', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <ConsultingView initialConsulting={sampleConsulting} initialLaws={sampleLaws} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(CONTACTS.lawyerName)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uzMessages.consulting.writeTelegram })).toHaveAttribute(
      'href',
      CONTACTS.telegramUrl,
    );
    expect(screen.getByRole('link', { name: CONTACTS.phoneDisplay })).toHaveAttribute(
      'href',
      CONTACTS.phoneHref,
    );

    expect(screen.getByText(uzMessages.consulting.services.item1)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.consulting.services.item4)).toBeInTheDocument();
    expect(screen.getByText('Ishga tiklash nizosi')).toBeInTheDocument();
    expect(screen.getByText('Sud qarori bilan tiklandi.')).toBeInTheDocument();

    expect(document.getElementById('law-1')).not.toBeNull();
    expect(screen.getByText('Oʻzbekiston Respublikasi Konstitutsiyasi')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uzMessages.consulting.openLexUz })).toHaveAttribute(
      'href',
      LEX_UZ_URL,
    );
  });

  it('builds LegalService + BreadcrumbList JSON-LD without < injection', () => {
    const jsonLd = buildConsultingJsonLd({
      locale: 'uz',
      description: 'Test <script>',
      homeLabel: 'Bosh sahifa',
      consultingLabel: 'Maslahat',
    });

    expect(jsonLd['@graph']).toHaveLength(2);
    expect(jsonLd['@graph'][0]).toMatchObject({
      '@type': 'LegalService',
      telephone: CONTACTS.phoneDisplay,
      provider: { '@type': 'Person', name: CONTACTS.lawyerName },
    });
    expect(jsonLd['@graph'][1]).toMatchObject({
      '@type': 'BreadcrumbList',
    });

    const serialized = serializeJsonLd(jsonLd);
    expect(serialized).not.toContain('<');
    expect(serialized).toContain('\\u003cscript>');
  });

  it('renders error states when client queries fail without initial data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(null, { status: 500 }))),
    );

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <ConsultingView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await waitFor(() =>
      expect(screen.getAllByText(uzMessages.consulting.loadError).length).toBeGreaterThan(0),
    );
  });
});
