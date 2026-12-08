'use client';

import { useQuery } from '@tanstack/react-query';
import { getTopics } from '../api/topic-api';
import type { TopicsResponse } from './schemas';

export const topicKeys = {
  all: ['topics'] as const,
  list: () => [...topicKeys.all, 'list'] as const,
};

export type UseTopicsOptions = {
  initialData?: TopicsResponse | undefined;
};

export function useTopics(options?: UseTopicsOptions) {
  const query = useQuery<TopicsResponse>({
    queryKey: topicKeys.list(),
    queryFn: ({ signal }) => getTopics({ signal }),
    ...(options?.initialData !== undefined ? { initialData: options.initialData } : {}),
  });

  return {
    ...query,
    topics: query.data?.topics ?? [],
  };
}
