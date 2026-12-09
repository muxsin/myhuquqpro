'use client';

import { useFormatter, useTranslations } from 'next-intl';
import type { AuditEntry } from '@/entities/audit-entry';
import { DataTable, type DataTableColumn } from '@/shared/ui';

type AuditTableProps = {
  items: readonly AuditEntry[];
  loading: boolean;
  onSelect: (entry: AuditEntry) => void;
};

export function AuditTable({ items, loading, onSelect }: AuditTableProps) {
  const t = useTranslations('admin.auditLog');
  const format = useFormatter();

  const columns: readonly DataTableColumn<AuditEntry>[] = [
    {
      id: 'time',
      header: t('columns.time'),
      cell: (row) =>
        format.dateTime(new Date(row.createdAt), {
          dateStyle: 'short',
          timeStyle: 'medium',
          timeZone: 'Asia/Tashkent',
        }),
      cellClassName: 'whitespace-nowrap tabular-nums',
    },
    {
      id: 'actor',
      header: t('columns.actor'),
      cell: (row) => row.actorName ?? row.actorId ?? t('system'),
    },
    { id: 'action', header: t('columns.action'), cell: (row) => row.action },
    { id: 'entity', header: t('columns.entity'), cell: (row) => row.entity },
    {
      id: 'entityId',
      header: t('columns.entityId'),
      cell: (row) => row.entityId ?? '—',
      cellClassName: 'max-w-48 truncate',
    },
    {
      id: 'details',
      header: <span className="sr-only">{t('columns.details')}</span>,
      cell: (row) => (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onSelect(row);
          }}
          className="rounded-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          {t('columns.details')}
        </button>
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
      loadingRows={8}
      getRowKey={(row) => row.id}
      onRowClick={onSelect}
    />
  );
}
