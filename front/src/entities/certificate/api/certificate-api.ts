import { httpClient, serverFetch } from '@/shared/api';
import type { AppLocale } from '@/shared/i18n';
import {
  MyCertificatesResponseSchema,
  PublicCertificateSchema,
  type MyCertificatesResponse,
  type PublicCertificate,
} from '../model/schemas';

export type GetMyCertificatesOptions = {
  signal?: AbortSignal | undefined;
};

export type VerifyCertificateServerOptions = {
  locale?: AppLocale | undefined;
  clientIp?: string | undefined;
  signal?: AbortSignal | undefined;
};

export function getMyCertificates(
  options?: GetMyCertificatesOptions,
): Promise<MyCertificatesResponse> {
  return httpClient.get('/me/certificates', {
    schema: MyCertificatesResponseSchema,
    signal: options?.signal,
  });
}

export function verifyCertificateServer(
  code: string,
  options?: VerifyCertificateServerOptions,
): Promise<PublicCertificate> {
  const normalized = code.trim().toUpperCase();
  const headers = options?.clientIp ? { 'x-forwarded-for': options.clientIp } : undefined;

  return serverFetch(`/certificates/${encodeURIComponent(normalized)}`, {
    cache: 'no-store',
    locale: options?.locale,
    headers,
    schema: PublicCertificateSchema,
    signal: options?.signal,
  });
}
