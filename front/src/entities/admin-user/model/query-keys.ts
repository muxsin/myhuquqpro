import type { AdminUsersQuery } from './schemas';

export const adminUserKeys = {
  all: ['admin-users'] as const,
  list: (query: AdminUsersQuery) => [...adminUserKeys.all, 'list', query] as const,
};
