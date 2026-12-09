'use client';

import { ChevronDown, ChevronUp } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { AdminLectureListItem } from '@/entities/admin-lecture';
import { pickI18nText } from '@/shared/lib';
import { Button, DataTable, type DataTableColumn } from '@/shared/ui';
import { DeleteLectureButton } from './delete-lecture-button';

type AdminLecturesTableProps = {
  items: readonly AdminLectureListItem[];
  loading: boolean;
  busy: boolean;
  onEdit: (id: string) => void;
  onMove: (index: number, delta: -1 | 1) => void;
};

export function AdminLecturesTable({
  items,
  loading,
  busy,
  onEdit,
  onMove,
}: AdminLecturesTableProps) {
  const t = useTranslations('admin.lectures');
  const locale = useLocale();

  const columns: readonly DataTableColumn<AdminLectureListItem>[] = [
    {
      id: 'position',
      header: t('columns.position'),
      cell: (row) => row.position,
      cellClassName: 'tabular-nums',
    },
    {
      id: 'heading',
      header: t('columns.heading'),
      cell: (row) => pickI18nText(row.heading, locale),
      cellClassName: 'max-w-96 truncate',
    },
    {
      id: 'actions',
      header: <span className="sr-only">{t('columns.actions')}</span>,
      cell: (row) => {
        const index = items.indexOf(row);
        const heading = pickI18nText(row.heading, locale);
        return (
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t('moveUp', { heading })}
              disabled={busy || index <= 0}
              onClick={() => onMove(index, -1)}
            >
              <ChevronUp className="size-4.5" aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t('moveDown', { heading })}
              disabled={busy || index < 0 || index >= items.length - 1}
              onClick={() => onMove(index, 1)}
            >
              <ChevronDown className="size-4.5" aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              aria-label={t('editLabel', { heading })}
              onClick={() => onEdit(row.id)}
            >
              {t('edit')}
            </Button>
            <DeleteLectureButton id={row.id} heading={heading} />
          </div>
        );
      },
      align: 'right',
    },
  ];

  return (
    <DataTable
      caption={t('title')}
      columns={columns}
      data={items}
      loading={loading}
      loadingRows={6}
      getRowKey={(row) => row.id}
    />
  );
}
