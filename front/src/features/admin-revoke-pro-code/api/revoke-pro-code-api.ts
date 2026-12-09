import { httpClient } from '@/shared/api';
import { AdminProCodeSchema, type AdminProCode } from '@/entities/pro-code';

export function revokeAdminProCode(id: string): Promise<AdminProCode> {
  return httpClient.post(`/admin/pro-codes/${encodeURIComponent(id)}/revoke`, undefined, {
    schema: AdminProCodeSchema,
  });
}
