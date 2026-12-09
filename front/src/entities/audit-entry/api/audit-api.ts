import { httpClient } from '@/shared/api';
import {
  AuditLogResponseSchema,
  type AuditLogFilters,
  type AuditLogResponse,
} from '../model/schemas';

export type GetAuditLogOptions = {
  filters?: AuditLogFilters | undefined;
  cursor?: string | undefined;
  signal?: AbortSignal | undefined;
};

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function toBoundary(value: string, boundary: 'start' | 'end'): string {
  if (!DAY_RE.test(value)) {
    return value;
  }
  const time = boundary === 'start' ? '00:00:00.000' : '23:59:59.999';
  return new Date(`${value}T${time}+05:00`).toISOString();
}

export function buildAuditLogPath(filters: AuditLogFilters = {}, cursor?: string): string {
  const query = new URLSearchParams();
  if (filters.actorId) query.set('actorId', filters.actorId);
  if (filters.entity) query.set('entity', filters.entity);
  if (filters.action) query.set('action', filters.action);
  if (filters.from) query.set('from', toBoundary(filters.from, 'start'));
  if (filters.to) query.set('to', toBoundary(filters.to, 'end'));
  if (cursor) query.set('cursor', cursor);
  const search = query.toString();
  return search ? `/admin/audit-log?${search}` : '/admin/audit-log';
}

export function getAuditLog(options: GetAuditLogOptions = {}): Promise<AuditLogResponse> {
  return httpClient.get(buildAuditLogPath(options.filters, options.cursor), {
    schema: AuditLogResponseSchema,
    signal: options.signal,
  });
}
