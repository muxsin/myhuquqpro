'use client';

import { useQuery } from '@tanstack/react-query';
import { getAdminQuestions } from '../api/admin-questions-api';
import { adminQuestionKeys } from './query-keys';
import type { AdminQuestionListResponse, AdminQuestionsQuery } from './schemas';

export function useAdminQuestions(query: AdminQuestionsQuery) {
  return useQuery<AdminQuestionListResponse>({
    queryKey: adminQuestionKeys.list(query),
    queryFn: ({ signal }) => getAdminQuestions(query, signal),
    placeholderData: (previous) => previous,
  });
}
