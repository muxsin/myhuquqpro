'use client';

import { useQuery } from '@tanstack/react-query';
import { getAdminTopics } from '../api/admin-topics-api';
import { adminTopicKeys } from './query-keys';
import type { AdminTopicListResponse } from './schemas';

export function useAdminTopics() {
  return useQuery<AdminTopicListResponse>({
    queryKey: adminTopicKeys.list(),
    queryFn: ({ signal }) => getAdminTopics(signal),
  });
}
