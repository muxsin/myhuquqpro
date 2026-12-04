'use client';

import { useQuery } from '@tanstack/react-query';
import { getTopics } from '../api/topic-api';
import type { TopicsResponse } from './schemas';

export const topicKeys = {
  all: ['topics'] as const,
  list: () => [...topicKeys.all, 'list'] as const,
};

export function useTopics() {
  const query = useQuery<TopicsResponse>({
    queryKey: topicKeys.list(),
    queryFn: ({ signal }) => getTopics({ signal }),
  });

  return {
    ...query,
    topics: query.data?.topics ?? [],
  };
}
