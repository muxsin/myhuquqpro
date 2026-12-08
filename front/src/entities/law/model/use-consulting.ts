'use client';

import { useQuery } from '@tanstack/react-query';
import { getConsulting } from '../api/law-api';
import { consultingKeys } from './query-keys';
import type { ConsultingResponse } from './schemas';

export type UseConsultingOptions = {
  initialData?: ConsultingResponse | undefined;
};

export function useConsulting(options?: UseConsultingOptions) {
  const query = useQuery<ConsultingResponse>({
    queryKey: consultingKeys.list(),
    queryFn: ({ signal }) => getConsulting({ signal }),
    ...(options?.initialData !== undefined ? { initialData: options.initialData } : {}),
  });

  return {
    ...query,
    cases: query.data?.cases ?? [],
  };
}
