import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LandingPageResponse } from '@/entities/site';
import { CONTACTS, LANDING_SLUGS, ROUTES } from '@/shared/config';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { LandingView } from './index';

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

const sampleLanding: LandingPageResponse = {
  item: {
    slug: 'huquq-milliy-sertifikat',
    title: { uz: 'Huquq milliy sertifikat — MyHuquqPro.uz' },
    description: { uz: 'Huquq milliy sertifikat imtihoniga tayyorgarlik.' },
    keywords: { uz: 'huquq, milliy sertifikat' },
    pill: { uz: 'Milliy sertifikat' },
    h1: { uz: 'Huquq fanidan milliy sertifikat imtihoniga tayyorgarlik' },
    lead: { uz: '45 ta savol va 90 daqiqalik sinov formatiga mos tayyorgarlik.' },
    blocks: [
      {
        heading: { uz: 'Imtihon tuzilishi' },
        body: { uz: 'Y-1, Y-2 va ochiq savollar boʻyicha amaliy mashqlar.' },
      },
      {
        heading: { uz: 'Tayyorgarlik tartibi' },
        body: { uz: 'Mavzu testlari va xatolar daftaridan muntazam foydalaning.' },
      },
    ],
    updatedAt: '2026-12-09T10:00:00.000Z',
  },
};

function renderWithProviders(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('views/landing', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders pill, h1, lead, primary links, body blocks, and links to the other 5 .html pages', () => {
    renderWithProviders(
      <LandingView slug="huquq-milliy-sertifikat" initialLanding={sampleLanding} />,
    );

    expect(screen.getByText('Milliy sertifikat')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Huquq fanidan milliy sertifikat imtihoniga tayyorgarlik',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('45 ta savol va 90 daqiqalik sinov formatiga mos tayyorgarlik.'),
    ).toBeInTheDocument();

    expect(screen.getByRole('link', { name: uzMessages.nav.tests })).toHaveAttribute(
      'href',
      ROUTES.tests,
    );
    expect(screen.getByRole('link', { name: uzMessages.nav.articles })).toHaveAttribute(
      'href',
      ROUTES.articles,
    );
    expect(screen.getByRole('link', { name: uzMessages.nav.consulting })).toHaveAttribute(
      'href',
      ROUTES.consulting,
    );
    expect(screen.getByRole('link', { name: uzMessages.landing.telegramLink })).toHaveAttribute(
      'href',
      CONTACTS.telegramUrl,
    );

    expect(
      screen.getByRole('heading', { level: 2, name: 'Imtihon tuzilishi' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Tayyorgarlik tartibi' }),
    ).toBeInTheDocument();

    const otherSlugs = LANDING_SLUGS.filter((slug) => slug !== 'huquq-milliy-sertifikat');
    for (const otherSlug of otherSlugs) {
      const label = uzMessages.landing.slugs[otherSlug];
      expect(screen.getByRole('link', { name: label })).toHaveAttribute(
        'href',
        `/${otherSlug}.html`,
      );
    }
    expect(
      screen.queryByRole('link', {
        name: uzMessages.landing.slugs['huquq-milliy-sertifikat'],
      }),
    ).not.toBeInTheDocument();
  });

  it('renders loading skeleton then recovers on retry when initialLanding is omitted', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(sampleLanding), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    renderWithProviders(<LandingView slug="huquq-milliy-sertifikat" />);

    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(uzMessages.landing.loadError)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: uzMessages.common.retry }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          level: 1,
          name: 'Huquq fanidan milliy sertifikat imtihoniga tayyorgarlik',
        }),
      ).toBeInTheDocument();
    });
  });

  it('renders empty state when blocks list is empty', () => {
    const emptyLanding: LandingPageResponse = {
      item: {
        ...sampleLanding.item,
        blocks: [],
      },
    };
    renderWithProviders(
      <LandingView slug="huquq-milliy-sertifikat" initialLanding={emptyLanding} />,
    );

    expect(screen.getByText(uzMessages.landing.emptyTitle)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uzMessages.nav.tests })).toHaveAttribute(
      'href',
      ROUTES.tests,
    );
  });
});
