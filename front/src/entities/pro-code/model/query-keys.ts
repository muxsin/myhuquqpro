import type { AdminProCodesQuery } from './schemas';

export const proCodeKeys = {
  all: ['admin-pro-codes'] as const,
  list: (query: AdminProCodesQuery) => [...proCodeKeys.all, 'list', query] as const,
};
