'use client';

import { useQuery } from '@tanstack/react-query';
import { getCheatsheet } from '../api/cheatsheet-api';
import { cheatsheetKeys } from './query-keys';
import type { CheatsheetResponse } from './schemas';

export type UseCheatsheetOptions = {
  initialData?: CheatsheetResponse | undefined;
};

export function useCheatsheet(options?: UseCheatsheetOptions) {
  const query = useQuery<CheatsheetResponse>({
    queryKey: cheatsheetKeys.list(),
    queryFn: ({ signal }) => getCheatsheet({ signal }),
    ...(options?.initialData !== undefined ? { initialData: options.initialData } : {}),
  });

  return {
    ...query,
    items: query.data?.items ?? [],
  };
}
