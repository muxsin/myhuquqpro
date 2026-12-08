'use client';

import { useQuery } from '@tanstack/react-query';
import { DUEL_PAGE_SIZE_DEFAULT } from '@/shared/config';
import { getMyDuels } from '../api/duel-api';
import { duelKeys } from './query-keys';
import type { MyDuelsResponse } from './schemas';

export type UseMyDuelsOptions = {
  page?: number | undefined;
  size?: number | undefined;
  enabled?: boolean | undefined;
};

export function useMyDuels(options: UseMyDuelsOptions = {}) {
  const page = options.page ?? 1;
  const size = options.size ?? DUEL_PAGE_SIZE_DEFAULT;
  const enabled = options.enabled ?? true;

  return useQuery<MyDuelsResponse>({
    queryKey: duelKeys.mineList(page, size),
    queryFn: ({ signal }) => getMyDuels({ page, size, signal }),
    enabled,
  });
}
