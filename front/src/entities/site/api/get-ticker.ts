import { httpClient, serverFetch } from '@/shared/api';
import { TICKER_CACHE_TAG, TICKER_REVALIDATE_SECONDS } from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import { TickerResponseSchema, type TickerResponse } from '../model/schemas';

export type GetTickerOptions = {
  signal?: AbortSignal | undefined;
};

export type GetTickerServerOptions = {
  locale?: AppLocale | undefined;
  revalidate?: number | false | undefined;
  signal?: AbortSignal | undefined;
};

export function getTicker(options?: GetTickerOptions): Promise<TickerResponse> {
  return httpClient.get('/ticker', {
    schema: TickerResponseSchema,
    signal: options?.signal,
  });
}

export function getTickerServer(options?: GetTickerServerOptions): Promise<TickerResponse> {
  return serverFetch('/ticker', {
    revalidate: options?.revalidate ?? TICKER_REVALIDATE_SECONDS,
    tags: [TICKER_CACHE_TAG],
    locale: options?.locale,
    schema: TickerResponseSchema,
    signal: options?.signal,
  });
}
