'use client';

import { useQuery } from '@tanstack/react-query';
import { getDuel } from '../api/duel-api';
import { duelKeys } from './query-keys';
import type { DuelViewResponse } from './schemas';

export type UseDuelOptions = {
  enabled?: boolean | undefined;
  refetchInterval?: number | false | undefined;
};

export function useDuel(slug: string, options: UseDuelOptions = {}) {
  const { enabled = true, refetchInterval } = options;

  return useQuery<DuelViewResponse>({
    queryKey: duelKeys.detail(slug),
    queryFn: ({ signal }) => getDuel(slug, { signal }),
    enabled: Boolean(slug) && enabled,
    retry: false,
    ...(refetchInterval !== undefined ? { refetchInterval } : {}),
  });
}
