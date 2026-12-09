'use client';

import { useFormatter, useTranslations } from 'next-intl';
import type { AdminProCode, ProCodeState } from '@/entities/pro-code';
import { RevokeProCodeButton } from '@/features/admin-revoke-pro-code';
import { Badge, DataTable, type BadgeProps, type DataTableColumn } from '@/shared/ui';

type AdminProCodesTableProps = {
  items: readonly AdminProCode[];
  loading: boolean;
};

const STATE_VARIANT: Record<ProCodeState, NonNullable<BadgeProps['variant']>> = {
  active: 'success',
  used: 'neutral',
  expired: 'warning',
  revoked: 'destructive',
};

export function AdminProCodesTable({ items, loading }: AdminProCodesTableProps) {
  const t = useTranslations('admin.proCodes');
  const format = useFormatter();

  const formatDate = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeZone: 'Asia/Tashkent' });

  const columns: readonly DataTableColumn<AdminProCode>[] = [
    {
      id: 'code',
      header: t('columns.code'),
      cell: (row) => <span className="tabular-nums">{`••••${row.codeHint}`}</span>,
      cellClassName: 'whitespace-nowrap',
    },
    {
      id: 'duration',
      header: t('columns.duration'),
      cell: (row) => t('days', { count: row.durationDays }),
      cellClassName: 'whitespace-nowrap tabular-nums',
    },
    {
      id: 'uses',
      header: t('columns.uses'),
      cell: (row) => `${row.usesCount} / ${row.maxUses}`,
      cellClassName: 'whitespace-nowrap tabular-nums',
    },
    {
      id: 'expires',
      header: t('columns.expires'),
      cell: (row) => (row.expiresAt ? formatDate(row.expiresAt) : '—'),
      cellClassName: 'whitespace-nowrap tabular-nums',
    },
    {
      id: 'note',
      header: t('columns.note'),
      cell: (row) => row.note ?? '—',
      cellClassName: 'max-w-64 truncate',
    },
    {
      id: 'state',
      header: t('columns.state'),
      cell: (row) => <Badge variant={STATE_VARIANT[row.state]}>{t(`state.${row.state}`)}</Badge>,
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
      cell: (row) => <RevokeProCodeButton code={row} />,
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
