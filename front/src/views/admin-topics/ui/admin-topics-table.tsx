'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { AdminTopic } from '@/entities/admin-topic';
import { pickI18nText } from '@/shared/lib';
import { Button, DataTable, type DataTableColumn } from '@/shared/ui';
import { DeleteTopicButton } from './delete-topic-button';

type AdminTopicsTableProps = {
  items: readonly AdminTopic[];
  loading: boolean;
  onEdit: (topic: AdminTopic) => void;
};

export function AdminTopicsTable({ items, loading, onEdit }: AdminTopicsTableProps) {
  const t = useTranslations('admin.topics');
  const locale = useLocale();

  const columns: readonly DataTableColumn<AdminTopic>[] = [
    {
      id: 'sort',
      header: t('columns.sort'),
      cell: (row) => row.sort,
      cellClassName: 'tabular-nums',
    },
    {
      id: 'name',
      header: t('columns.name'),
      cell: (row) => pickI18nText(row.name, locale),
      cellClassName: 'max-w-64 truncate',
    },
    {
      id: 'id',
      header: t('columns.id'),
      cell: (row) => <code className="text-body2-s">{row.id}</code>,
      cellClassName: 'whitespace-nowrap',
    },
    {
      id: 'questions',
      header: t('columns.questions'),
      cell: (row) => row.questionCount,
      cellClassName: 'tabular-nums',
    },
    {
      id: 'lectures',
      header: t('columns.lectures'),
      cell: (row) => row.lectureCount,
      cellClassName: 'tabular-nums',
    },
    {
      id: 'actions',
      header: <span className="sr-only">{t('columns.actions')}</span>,
      cell: (row) => {
        const name = pickI18nText(row.name, locale);
        return (
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              aria-label={t('editLabel', { name })}
              onClick={() => onEdit(row)}
            >
              {t('edit')}
            </Button>
            <DeleteTopicButton topic={row} name={name} />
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
      loadingRows={8}
      getRowKey={(row) => row.id}
    />
  );
}
