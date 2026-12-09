import { httpClient } from '@/shared/api';
import { AdminUserSchema, type AdminUser } from '@/entities/admin-user';

export function blockAdminUser(id: string): Promise<AdminUser> {
  return httpClient.post(`/admin/users/${encodeURIComponent(id)}/block`, undefined, {
    schema: AdminUserSchema,
  });
}

export function unblockAdminUser(id: string): Promise<AdminUser> {
  return httpClient.post(`/admin/users/${encodeURIComponent(id)}/unblock`, undefined, {
    schema: AdminUserSchema,
  });
}
