'use client';

import { useQuery } from '@tanstack/react-query';
import { getShopItems } from '../api/shop-api';
import { shopKeys } from './query-keys';
import type { ShopResponse } from './schemas';

export type UseShopItemsOptions = {
  initialData?: ShopResponse | undefined;
};

export function useShopItems(options?: UseShopItemsOptions) {
  const query = useQuery<ShopResponse>({
    queryKey: shopKeys.list(),
    queryFn: ({ signal }) => getShopItems({ signal }),
    ...(options?.initialData !== undefined ? { initialData: options.initialData } : {}),
  });

  return {
    ...query,
    items: query.data?.items ?? [],
  };
}
