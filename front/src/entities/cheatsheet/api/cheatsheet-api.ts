import { httpClient, serverFetch } from '@/shared/api';
import { CHEATSHEET_CACHE_TAG, MEDIA_REVALIDATE_SECONDS } from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import type { CheatsheetResponse } from '../model/schemas';

export type GetCheatsheetOptions = {
  signal?: AbortSignal | undefined;
};

export type GetCheatsheetServerOptions = {
  locale?: AppLocale | undefined;
  revalidate?: number | false | undefined;
  signal?: AbortSignal | undefined;
};

export async function getCheatsheet(options?: GetCheatsheetOptions): Promise<CheatsheetResponse> {
  const { CheatsheetResponseSchema } = await import('../model/schemas');
  return httpClient.get('/cheatsheet', {
    schema: CheatsheetResponseSchema,
    signal: options?.signal,
  });
}

export async function getCheatsheetServer(
  options?: GetCheatsheetServerOptions,
): Promise<CheatsheetResponse> {
  const { CheatsheetResponseSchema } = await import('../model/schemas');
  return serverFetch('/cheatsheet', {
    revalidate: options?.revalidate ?? MEDIA_REVALIDATE_SECONDS,
    tags: [CHEATSHEET_CACHE_TAG],
    locale: options?.locale,
    schema: CheatsheetResponseSchema,
    signal: options?.signal,
  });
}
