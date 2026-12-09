'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { getAuditLog } from '../api/audit-api';
import type { AuditLogFilters, AuditLogResponse } from './schemas';

export const auditLogKeys = {
  all: ['audit-log'] as const,
  list: (filters: AuditLogFilters) => [...auditLogKeys.all, 'list', filters] as const,
};

export function useAuditLog(filters: AuditLogFilters) {
  const query = useInfiniteQuery<
    AuditLogResponse,
    Error,
    { pages: AuditLogResponse[] },
    readonly unknown[],
    string | undefined
  >({
    queryKey: auditLogKeys.list(filters),
    initialPageParam: undefined,
    queryFn: ({ pageParam, signal }) => getAuditLog({ filters, cursor: pageParam, signal }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  return {
    ...query,
    items: query.data?.pages.flatMap((page) => page.items) ?? [],
  };
}
