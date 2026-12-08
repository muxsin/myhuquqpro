'use client';

import { useQuery } from '@tanstack/react-query';
import { getLegalEnglish } from '../api/legal-english-api';
import { legalTermKeys } from './query-keys';
import type { LegalEnglishResponse } from './schemas';

export type UseLegalEnglishOptions = {
  initialData?: LegalEnglishResponse | undefined;
};

export function useLegalEnglish(options?: UseLegalEnglishOptions) {
  const query = useQuery<LegalEnglishResponse>({
    queryKey: legalTermKeys.list(),
    queryFn: ({ signal }) => getLegalEnglish({ signal }),
    ...(options?.initialData !== undefined ? { initialData: options.initialData } : {}),
  });

  return {
    ...query,
    terms: query.data?.terms ?? [],
    collocations: query.data?.collocations ?? [],
  };
}
