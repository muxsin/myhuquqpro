import { httpClient } from '@/shared/api';
import {
  AdminUserListResponseSchema,
  type AdminUserListResponse,
  type AdminUsersQuery,
} from '../model/schemas';

export const ADMIN_USERS_PAGE_SIZE = 20;
export const ADMIN_USERS_SEARCH_MIN = 2;

export function buildAdminUsersPath(query: AdminUsersQuery): string {
  const params = new URLSearchParams();
  const q = query.q?.trim();
  if (q && q.length >= ADMIN_USERS_SEARCH_MIN) params.set('q', q.slice(0, 100));
  if (query.role) params.set('role', query.role);
  if (query.status) params.set('status', query.status);
  params.set('page', String(query.page ?? 1));
  params.set('size', String(query.size ?? ADMIN_USERS_PAGE_SIZE));
  return `/admin/users?${params.toString()}`;
}

export function getAdminUsers(
  query: AdminUsersQuery,
  signal?: AbortSignal,
): Promise<AdminUserListResponse> {
  return httpClient.get(buildAdminUsersPath(query), {
    schema: AdminUserListResponseSchema,
    signal,
  });
}
