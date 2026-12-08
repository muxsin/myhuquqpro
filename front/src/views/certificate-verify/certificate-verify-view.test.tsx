import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { PublicCertificate } from '@/entities/certificate';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { CertificateVerifyView } from './index';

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

const validCertificate: PublicCertificate = {
  publicCode: 'MHP-2345-ABCD',
  holderName: 'Ali Valiyev',
  topicId: 'constitution',
  topicName: { uz: 'Konstitutsiyaviy huquq' },
  percent: 95,
  grade: 'A+',
  issuedAt: '2026-12-08T10:00:00.000Z',
};

describe('views/certificate-verify', () => {
  it('renders CertificateSheet when certificate is valid', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <CertificateVerifyView result={{ status: 'valid', certificate: validCertificate }} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.certificateViews.verify.verifiedBadge)).toBeInTheDocument();
    expect(screen.getByText('Ali Valiyev')).toBeInTheDocument();
    expect(screen.getByText('MHP-2345-ABCD')).toBeInTheDocument();
  });

  it('renders 404, 422, 429, and generic error states', () => {
    const { rerender } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <CertificateVerifyView result={{ status: 'not_found', code: 'MHP-2345-ZZZZ' }} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText(uzMessages.certificateViews.verify.notFoundTitle)).toBeInTheDocument();
    expect(screen.getByText('MHP-2345-ZZZZ kodli sertifikat mavjud emas.')).toBeInTheDocument();

    rerender(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <CertificateVerifyView result={{ status: 'invalid_code', code: 'BAD' }} />
      </NextIntlClientProvider>,
    );
    expect(
      screen.getByText(uzMessages.certificateViews.verify.invalidCodeTitle),
    ).toBeInTheDocument();

    rerender(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <CertificateVerifyView result={{ status: 'rate_limited', code: 'MHP-2345-ABCD' }} />
      </NextIntlClientProvider>,
    );
    expect(
      screen.getByText(uzMessages.certificateViews.verify.rateLimitedTitle),
    ).toBeInTheDocument();

    rerender(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <CertificateVerifyView result={{ status: 'error', code: 'MHP-2345-ABCD' }} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText(uzMessages.certificateViews.verify.loadError)).toBeInTheDocument();
  });
});
