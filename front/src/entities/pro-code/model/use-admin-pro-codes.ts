'use client';

import { useQuery } from '@tanstack/react-query';
import { getAdminProCodes } from '../api/pro-codes-api';
import { proCodeKeys } from './query-keys';
import type { AdminProCodeListResponse, AdminProCodesQuery } from './schemas';

export function useAdminProCodes(query: AdminProCodesQuery) {
  return useQuery<AdminProCodeListResponse>({
    queryKey: proCodeKeys.list(query),
    queryFn: ({ signal }) => getAdminProCodes(query, signal),
    placeholderData: (previous) => previous,
  });
}
