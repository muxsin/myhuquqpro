'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  ADMIN_USERS_PAGE_SIZE,
  ADMIN_USERS_SEARCH_MIN,
  useAdminUsers,
  type AdminUserRole,
  type AdminUserStatus,
} from '@/entities/admin-user';
import { useSession } from '@/entities/session';
import { isForbiddenError } from '@/shared/api';
import {
  DataTablePagination,
  EmptyState,
  ErrorState,
  SearchInput,
  SegmentedControl,
} from '@/shared/ui';
import { AdminUsersTable } from './admin-users-table';

type RoleFilter = 'all' | AdminUserRole;
type StatusFilter = 'all' | AdminUserStatus;

export function AdminUsersView() {
  const t = useTranslations('admin.users');
  const { user: me } = useSession();
  const [role, setRole] = useState<RoleFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const trimmed = search.trim();
  const users = useAdminUsers({
    q: trimmed.length >= ADMIN_USERS_SEARCH_MIN ? trimmed : undefined,
    role: role === 'all' ? undefined : role,
    status: status === 'all' ? undefined : status,
    page,
    size: ADMIN_USERS_PAGE_SIZE,
  });
  const forbidden = isForbiddenError(users.error);
  const items = users.data?.items ?? [];

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-h2 text-foreground">{t('title')}</h1>
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput
          className="max-w-sm"
          aria-label={t('search')}
          placeholder={t('search')}
          clearLabel={t('clearSearch')}
          onSearch={(value) => {
            setSearch(value);
            setPage(1);
          }}
        />
        <SegmentedControl<RoleFilter>
          aria-label={t('roleFilter')}
          value={role}
          onValueChange={(value) => {
            setRole(value);
            setPage(1);
          }}
          options={[
            { value: 'all', label: t('filterAll') },
            { value: 'user', label: t('role.user') },
            { value: 'admin', label: t('role.admin') },
          ]}
        />
        <SegmentedControl<StatusFilter>
          aria-label={t('statusFilter')}
          value={status}
          onValueChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          options={[
            { value: 'all', label: t('filterAll') },
            { value: 'active', label: t('status.active') },
            { value: 'blocked', label: t('status.blocked') },
          ]}
        />
      </div>
      {users.isError ? (
        <ErrorState
          title={forbidden ? t('forbiddenTitle') : t('errorTitle')}
          description={forbidden ? t('forbiddenDescription') : t('errorDescription')}
          retryLabel={t('retry')}
          onRetry={forbidden ? undefined : () => void users.refetch()}
        />
      ) : !users.isPending && items.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <>
          <AdminUsersTable items={items} loading={users.isPending} currentUserId={me?.id} />
          <DataTablePagination
            page={page}
            pageSize={ADMIN_USERS_PAGE_SIZE}
            total={users.data?.total ?? 0}
            onPageChange={setPage}
            previousLabel={t('previous')}
            nextLabel={t('next')}
          />
        </>
      )}
    </section>
  );
}
