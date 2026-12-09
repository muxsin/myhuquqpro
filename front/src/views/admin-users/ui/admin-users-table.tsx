'use client';

import { useFormatter, useTranslations } from 'next-intl';
import type { AdminUser } from '@/entities/admin-user';
import { BlockUserButton } from '@/features/admin-block-user';
import { GrantProButton } from '@/features/admin-grant-pro';
import { Badge, DataTable, type DataTableColumn } from '@/shared/ui';

type AdminUsersTableProps = {
  items: readonly AdminUser[];
  loading: boolean;
  currentUserId: string | undefined;
};

export function AdminUsersTable({ items, loading, currentUserId }: AdminUsersTableProps) {
  const t = useTranslations('admin.users');
  const format = useFormatter();

  const formatDate = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeZone: 'Asia/Tashkent' });

  const columns: readonly DataTableColumn<AdminUser>[] = [
    {
      id: 'name',
      header: t('columns.name'),
      cell: (row) => <span className="text-body2-m">{row.name}</span>,
      cellClassName: 'max-w-56 truncate',
    },
    {
      id: 'email',
      header: t('columns.email'),
      cell: (row) => row.email ?? '—',
      cellClassName: 'max-w-64 truncate',
    },
    {
      id: 'role',
      header: t('columns.role'),
      cell: (row) => (
        <span className="inline-flex flex-wrap items-center gap-1">
          <Badge variant={row.role === 'admin' ? 'info' : 'neutral'}>{t(`role.${row.role}`)}</Badge>
          {row.isOwner ? <Badge variant="accent">{t('owner')}</Badge> : null}
        </span>
      ),
    },
    {
      id: 'coins',
      header: t('columns.coins'),
      cell: (row) => format.number(row.coins),
      cellClassName: 'tabular-nums',
      align: 'right',
    },
    {
      id: 'proUntil',
      header: t('columns.proUntil'),
      cell: (row) => (row.proUntil ? formatDate(row.proUntil) : '—'),
      cellClassName: 'whitespace-nowrap tabular-nums',
    },
    {
      id: 'status',
      header: t('columns.status'),
      cell: (row) => (
        <Badge variant={row.status === 'active' ? 'success' : 'destructive'}>
          {t(`status.${row.status}`)}
        </Badge>
      ),
    },
    {
      id: 'created',
      header: t('columns.created'),
      cell: (row) => formatDate(row.createdAt),
      cellClassName: 'whitespace-nowrap tabular-nums',
    },
    {
      id: 'actions',
      header: <span className="sr-only">{t('columns.actions')}</span>,
      cell: (row) => (
        <div className="flex justify-end gap-2">
          <GrantProButton user={row} />
          <BlockUserButton user={row} currentUserId={currentUserId} />
        </div>
      ),
      align: 'right',
    },
  ];

  return (
    <DataTable
      caption={t('title')}
      columns={columns}
      data={items}
      loading={loading}
      loadingRows={10}
      getRowKey={(row) => row.id}
    />
  );
}
