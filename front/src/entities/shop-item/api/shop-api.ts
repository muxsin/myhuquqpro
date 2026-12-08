import { httpClient, serverFetch } from '@/shared/api';
import { SHOP_CACHE_TAG, SHOP_REVALIDATE_SECONDS } from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import { ShopResponseSchema, type ShopResponse } from '../model/schemas';

export type GetShopItemsOptions = {
  signal?: AbortSignal | undefined;
};

export type GetShopItemsServerOptions = {
  locale?: AppLocale | undefined;
  revalidate?: number | false | undefined;
  signal?: AbortSignal | undefined;
};

export function getShopItems(options?: GetShopItemsOptions): Promise<ShopResponse> {
  return httpClient.get('/shop', {
    schema: ShopResponseSchema,
    signal: options?.signal,
  });
}

export function getShopItemsServer(options?: GetShopItemsServerOptions): Promise<ShopResponse> {
  return serverFetch('/shop', {
    revalidate: options?.revalidate ?? SHOP_REVALIDATE_SECONDS,
    tags: [SHOP_CACHE_TAG],
    locale: options?.locale,
    schema: ShopResponseSchema,
    signal: options?.signal,
  });
}
