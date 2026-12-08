import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { certificateKeys, type MyCertificateItem } from '@/entities/certificate';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { CertificateList } from './index';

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

const sampleCert: MyCertificateItem = {
  id: 'cert-1',
  publicCode: 'MHP-2345-ABCD',
  topicId: 'constitution',
  topicName: { uz: 'Konstitutsiyaviy huquq' },
  attemptId: 'att-1',
  holderName: 'Ali Valiyev',
  percent: 95,
  grade: 'A+',
  issuedAt: '2026-12-08T10:00:00.000Z',
};

describe('widgets/certificate-list', () => {
  beforeEach(() => {
    resetAuthRefreshState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders loading skeleton, error retry, empty state, and certificate rows with download & verify links', async () => {
    const user = userEvent.setup();

    const loadingClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => new Promise(() => undefined)),
    );

    const { unmount: unmountLoading } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={loadingClient}>
          <CertificateList />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();
    unmountLoading();

    let shouldSucceed = false;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => {
        if (!shouldSucceed) {
          return Promise.resolve(
            new Response(JSON.stringify({ error: { code: 'INTERNAL', message: 'Fail' } }), {
              status: 500,
            }),
          );
        }
        return Promise.resolve(new Response(JSON.stringify({ items: [] }), { status: 200 }));
      }),
    );

    const errorClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { unmount: unmountError } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={errorClient}>
          <CertificateList />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(await screen.findByText(uzMessages.certificate.listLoadError)).toBeInTheDocument();
    shouldSucceed = true;
    await user.click(screen.getByRole('button', { name: uzMessages.common.retry }));

    await waitFor(() =>
      expect(screen.getByText(uzMessages.certificate.emptyTitle)).toBeInTheDocument(),
    );
    expect(screen.getByRole('link', { name: uzMessages.certificate.goToCourse })).toHaveAttribute(
      'href',
      '/kurs',
    );
    unmountError();

    const dataClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    dataClient.setQueryData(certificateKeys.mine(), { items: [sampleCert] });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={dataClient}>
          <CertificateList />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('Konstitutsiyaviy huquq')).toBeInTheDocument();
    expect(screen.getByText('MHP-2345-ABCD')).toBeInTheDocument();
    expect(screen.getByText('08.12.2026')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: uzMessages.certificate.downloadPng }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: uzMessages.certificate.downloadPdf }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uzMessages.certificate.verifyLink })).toHaveAttribute(
      'href',
      '/sertifikat/MHP-2345-ABCD',
    );
  });
});
