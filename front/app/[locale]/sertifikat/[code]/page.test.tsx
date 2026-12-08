import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api';

const { setRequestLocaleMock, headersMock, verifyCertificateServerMock } = vi.hoisted(() => ({
  setRequestLocaleMock: vi.fn(),
  headersMock: vi.fn(),
  verifyCertificateServerMock: vi.fn(),
}));

vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn().mockResolvedValue((key: string) => key),
  setRequestLocale: setRequestLocaleMock,
}));

vi.mock('next/headers', () => ({
  headers: headersMock,
}));

vi.mock('@/entities/certificate', () => ({
  verifyCertificateServer: verifyCertificateServerMock,
}));

vi.mock('@/views/certificate-verify', () => ({
  CertificateVerifyView: ({ result }: { result: unknown }) => result,
}));

import CertificateVerifyPage, { dynamic, generateMetadata } from './page';

describe('app/[locale]/sertifikat/[code]/page', () => {
  beforeEach(() => {
    setRequestLocaleMock.mockReset();
    headersMock.mockReset();
    verifyCertificateServerMock.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('forces dynamic no-store SSR and sets robots noindex', async () => {
    expect(dynamic).toBe('force-dynamic');
    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: 'uz', code: 'MHP-2345-ABCD' }),
    });
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it('forwards x-forwarded-for to verifyCertificateServer and maps 404/422/429 states', async () => {
    headersMock.mockResolvedValue(new Headers({ 'x-forwarded-for': '198.51.100.7' }));
    verifyCertificateServerMock.mockResolvedValueOnce({
      publicCode: 'MHP-2345-ABCD',
      holderName: 'Ali',
      topicId: 'constitution',
      topicName: { uz: 'Konstitutsiya' },
      percent: 95,
      grade: 'A+',
      issuedAt: '2026-12-08T10:00:00.000Z',
    });

    const validElement = await CertificateVerifyPage({
      params: Promise.resolve({ locale: 'uz', code: 'mhp-2345-abcd' }),
    });
    expect(verifyCertificateServerMock).toHaveBeenCalledWith('MHP-2345-ABCD', {
      locale: 'uz',
      clientIp: '198.51.100.7',
    });
    expect((validElement as { props: { result: { status: string } } }).props.result.status).toBe(
      'valid',
    );

    verifyCertificateServerMock.mockRejectedValueOnce(
      new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Missing' }),
    );
    const notFoundEl = await CertificateVerifyPage({
      params: Promise.resolve({ locale: 'uz', code: 'MHP-2345-ZZZZ' }),
    });
    expect((notFoundEl as { props: { result: { status: string } } }).props.result.status).toBe(
      'not_found',
    );

    verifyCertificateServerMock.mockRejectedValueOnce(
      new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Bad code' }),
    );
    const invalidEl = await CertificateVerifyPage({
      params: Promise.resolve({ locale: 'uz', code: 'BAD' }),
    });
    expect((invalidEl as { props: { result: { status: string } } }).props.result.status).toBe(
      'invalid_code',
    );

    verifyCertificateServerMock.mockRejectedValueOnce(
      new ApiError({ status: 429, code: 'RATE_LIMITED', message: 'Too many' }),
    );
    const rateEl = await CertificateVerifyPage({
      params: Promise.resolve({ locale: 'uz', code: 'MHP-2345-ABCD' }),
    });
    expect((rateEl as { props: { result: { status: string } } }).props.result.status).toBe(
      'rate_limited',
    );
  });

  it('does not double-decode %25 and rejects dot/slash traversal before serverFetch', async () => {
    headersMock.mockResolvedValue(new Headers());
    verifyCertificateServerMock.mockRejectedValueOnce(
      new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Invalid' }),
    );

    const percentEl = await CertificateVerifyPage({
      params: Promise.resolve({ locale: 'uz', code: '%25' }),
    });
    expect(verifyCertificateServerMock).toHaveBeenCalledWith('%25', {
      locale: 'uz',
      clientIp: undefined,
    });
    expect((percentEl as { props: { result: { status: string } } }).props.result.status).toBe(
      'invalid_code',
    );

    verifyCertificateServerMock.mockReset();

    for (const unsafeCode of ['.', '..', 'foo/bar', 'foo\\bar']) {
      const unsafeEl = await CertificateVerifyPage({
        params: Promise.resolve({ locale: 'uz', code: unsafeCode }),
      });
      expect(unsafeEl.props.result.status).toBe('invalid_code');
    }
    expect(verifyCertificateServerMock).not.toHaveBeenCalled();
  });
});
