'use client';

import { useQuery } from '@tanstack/react-query';
import { getAdminUsers } from '../api/admin-users-api';
import { adminUserKeys } from './query-keys';
import type { AdminUserListResponse, AdminUsersQuery } from './schemas';

export function useAdminUsers(query: AdminUsersQuery) {
  return useQuery<AdminUserListResponse>({
    queryKey: adminUserKeys.list(query),
    queryFn: ({ signal }) => getAdminUsers(query, signal),
    placeholderData: (previous) => previous,
  });
}
