import { httpClient } from '@/shared/api';
import {
  AdminProCodeListResponseSchema,
  type AdminProCodeListResponse,
  type AdminProCodesQuery,
} from '../model/schemas';

export const ADMIN_PRO_CODES_PAGE_SIZE = 20;

export function buildAdminProCodesPath(query: AdminProCodesQuery): string {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  params.set('page', String(query.page ?? 1));
  params.set('size', String(query.size ?? ADMIN_PRO_CODES_PAGE_SIZE));
  return `/admin/pro-codes?${params.toString()}`;
}

export function getAdminProCodes(
  query: AdminProCodesQuery,
  signal?: AbortSignal,
): Promise<AdminProCodeListResponse> {
  return httpClient.get(buildAdminProCodesPath(query), {
    schema: AdminProCodeListResponseSchema,
    signal,
  });
}
