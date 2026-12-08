'use client';

import { useQuery } from '@tanstack/react-query';
import { getLaws } from '../api/law-api';
import { lawKeys } from './query-keys';
import type { LawsResponse } from './schemas';

export type UseLawsOptions = {
  initialData?: LawsResponse | undefined;
};

export function useLaws(options?: UseLawsOptions) {
  const query = useQuery<LawsResponse>({
    queryKey: lawKeys.list(),
    queryFn: ({ signal }) => getLaws({ signal }),
    ...(options?.initialData !== undefined ? { initialData: options.initialData } : {}),
  });

  return {
    ...query,
    items: query.data?.items ?? [],
  };
}
