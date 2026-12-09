'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { AdminQuestion } from '@/entities/admin-question';
import { pickI18nText } from '@/shared/lib';
import { Badge, Button, DataTable, type DataTableColumn } from '@/shared/ui';
import { DeleteQuestionButton } from './delete-question-button';

type AdminQuestionsTableProps = {
  items: readonly AdminQuestion[];
  loading: boolean;
  topicNames: ReadonlyMap<string, string>;
  onEdit: (question: AdminQuestion) => void;
};

export function AdminQuestionsTable({
  items,
  loading,
  topicNames,
  onEdit,
}: AdminQuestionsTableProps) {
  const t = useTranslations('admin.questions');
  const locale = useLocale();

  const columns: readonly DataTableColumn<AdminQuestion>[] = [
    {
      id: 'text',
      header: t('columns.text'),
      cell: (row) => pickI18nText(row.text, locale),
      cellClassName: 'max-w-96 truncate',
    },
    {
      id: 'topic',
      header: t('columns.topic'),
      cell: (row) => (row.topicId ? (topicNames.get(row.topicId) ?? row.topicId) : '—'),
      cellClassName: 'max-w-48 truncate',
    },
    {
      id: 'bank',
      header: t('columns.bank'),
      cell: (row) => <Badge variant="info">{t(`banks.${row.bank}`)}</Badge>,
    },
    {
      id: 'type',
      header: t('columns.type'),
      cell: (row) => t(`types.${row.type}`),
      cellClassName: 'whitespace-nowrap',
    },
    {
      id: 'status',
      header: t('columns.status'),
      cell: (row) => (
        <Badge variant={row.isActive ? 'success' : 'neutral'}>
          {row.isActive ? t('active') : t('inactive')}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: <span className="sr-only">{t('columns.actions')}</span>,
      cell: (row) =>
        row.readOnly ? (
          <Badge variant="neutral">{t('readOnly')}</Badge>
        ) : (
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              aria-label={t('editLabel', { id: row.id })}
              onClick={() => onEdit(row)}
            >
              {t('edit')}
            </Button>
            <DeleteQuestionButton id={row.id} />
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
