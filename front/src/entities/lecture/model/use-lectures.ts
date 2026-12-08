'use client';

import { useQuery } from '@tanstack/react-query';
import { getLectures } from '../api/lecture-api';
import { lectureKeys } from './query-keys';
import type { LecturesResponse } from './schemas';

export type UseLecturesOptions = {
  initialData?: LecturesResponse | undefined;
};

export function useLectures(options?: UseLecturesOptions) {
  const query = useQuery<LecturesResponse>({
    queryKey: lectureKeys.list(),
    queryFn: ({ signal }) => getLectures({ signal }),
    ...(options?.initialData !== undefined ? { initialData: options.initialData } : {}),
  });

  return {
    ...query,
    items: query.data?.items ?? [],
  };
}
