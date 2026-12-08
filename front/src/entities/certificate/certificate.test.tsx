import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAuthRefreshState } from '@/shared/api';
import uzMessages from '@/shared/i18n/messages/uz.json';
import {
  buildCertificateSvg,
  CERTIFICATE_SVG_HEIGHT,
  CERTIFICATE_SVG_WIDTH,
  CertificateCodeSchema,
  CertificateSheet,
  escapeXml,
  getMyCertificates,
  MyCertificatesResponseSchema,
  PublicCertificateSchema,
  useMyCertificates,
  verifyCertificateServer,
  type MyCertificateItem,
  type PublicCertificate,
} from './index';

const samplePublicCert: PublicCertificate = {
  publicCode: 'MHP-2345-ABCD',
  holderName: 'Ali Valiyev',
  topicId: 'constitution',
  topicName: { uz: 'Konstitutsiyaviy huquq', ru: 'Конституционное право' },
  percent: 95,
  grade: 'A+',
  issuedAt: '2026-12-08T10:00:00.000Z',
};

const sampleMyCert: MyCertificateItem = {
  id: 'cert-1',
  attemptId: 'att-1',
  ...samplePublicCert,
};

describe('entities/certificate', () => {
  beforeEach(() => {
    resetAuthRefreshState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env['API_INTERNAL_URL'];
  });

  it('validates certificate schemas and normalizes certificate codes', () => {
    expect(CertificateCodeSchema.parse(' mhp-2345-abcd ')).toBe('MHP-2345-ABCD');
    expect(() => CertificateCodeSchema.parse('MHP-01IO-ABCD')).toThrow();
    expect(PublicCertificateSchema.parse(samplePublicCert)).toEqual(samplePublicCert);
    expect(MyCertificatesResponseSchema.parse({ items: [sampleMyCert] })).toEqual({
      items: [sampleMyCert],
    });
  });

  it('fetches my certificates and verifies public certificates with no-store and x-forwarded-for', async () => {
    process.env['API_INTERNAL_URL'] = 'http://127.0.0.1:4000/api';
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/me/certificates')) {
        return Promise.resolve(
          new Response(JSON.stringify({ items: [sampleMyCert] }), { status: 200 }),
        );
      }
      return Promise.resolve(new Response(JSON.stringify(samplePublicCert), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(getMyCertificates()).resolves.toEqual({ items: [sampleMyCert] });
    await expect(
      verifyCertificateServer('mhp-2345-abcd', { locale: 'ru', clientIp: '203.0.113.10' }),
    ).resolves.toEqual(samplePublicCert);

    const [verifyUrl, verifyInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(verifyUrl).toContain('/certificates/MHP-2345-ABCD');
    expect(verifyInit.cache).toBe('no-store');
    expect(new Headers(verifyInit.headers).get('x-forwarded-for')).toBe('203.0.113.10');
  });

  it('useMyCertificates returns items from TanStack Query', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(new Response(JSON.stringify({ items: [sampleMyCert] }), { status: 200 })),
        ),
    );

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useMyCertificates(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.items).toEqual([sampleMyCert]);
  });

  it('builds 1200x850 XML-escaped SVG with embedded Geologica font, token/rgb colors, and no seal/sig', () => {
    const xssCert: PublicCertificate = {
      ...samplePublicCert,
      holderName: '<script>alert("xss")</script> & Oʻtkir',
    };

    expect(escapeXml(`a & <b> "c" 'd'`)).toBe('a &amp; &lt;b&gt; &quot;c&quot; &apos;d&apos;');

    const svg = buildCertificateSvg(xssCert, { locale: 'uz' });
    expect(svg).toContain(`viewBox="0 0 ${CERTIFICATE_SVG_WIDTH} ${CERTIFICATE_SVG_HEIGHT}"`);
    expect(svg).toContain('width="1200"');
    expect(svg).toContain('height="850"');
    expect(svg).toContain('@font-face');
    expect(svg).toContain('data:font/woff2;base64,');
    expect(svg).toContain('Sertifikat');
    expect(svg).toContain('MyHuquqPro.uz oʻquv kursi');
    expect(svg).toContain('MHP-2345-ABCD');
    expect(svg).toContain('myhuquqpro.uz/sertifikat/MHP-2345-ABCD');
    expect(svg).toContain('rgb(30, 58, 138)');
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; Oʻtkir');
  });

  it('renders CertificateSheet with holder, topic, score, date, code, and verify path', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <CertificateSheet certificate={samplePublicCert} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Sertifikat' })).toBeInTheDocument();
    expect(screen.getByText('MyHuquqPro.uz oʻquv kursi')).toBeInTheDocument();
    expect(screen.getByText('Ali Valiyev')).toBeInTheDocument();
    expect(screen.getByText('Konstitutsiyaviy huquq')).toBeInTheDocument();
    expect(screen.getByText('95% (A+)')).toBeInTheDocument();
    expect(screen.getByText('08.12.2026')).toBeInTheDocument();
    expect(screen.getByText('MHP-2345-ABCD')).toBeInTheDocument();
    expect(screen.getByText('myhuquqpro.uz/sertifikat/MHP-2345-ABCD')).toBeInTheDocument();
  });
});
