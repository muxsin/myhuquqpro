'use client';

import { Plus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { isForbiddenError } from '@/shared/api';
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  MoveButtons,
  type DataTableColumn,
} from '@/shared/ui';
import type { ContentRow, OrderedListConfig } from '../model/types';
import { useOrderedList } from '../model/use-ordered-list';
import { useSectionTranslations } from '../model/use-section-translations';
import { ContentItemSheet } from './content-item-sheet';
import { DeleteItemButton } from './delete-item-button';

export type AdminOrderedListProps<TItem extends ContentRow> = {
  config: OrderedListConfig<TItem>;
  headingLevel?: 'h1' | 'h2' | undefined;
};

type SheetState<TItem> = { mode: 'create' } | { mode: 'edit'; item: TItem } | null;

export function AdminOrderedList<TItem extends ContentRow>({
  config,
  headingLevel = 'h1',
}: AdminOrderedListProps<TItem>) {
  const namespace = `admin.${config.section}`;
  const t = useSectionTranslations(namespace);
  const tc = useTranslations('admin.content');
  const locale = useLocale();
  const list = useOrderedList(config);
  const [sheet, setSheet] = useState<SheetState<TItem>>(null);

  const canCreate = config.canCreate ?? true;
  const canDelete = config.canDelete ?? true;
  const items = list.query.data ?? [];
  const forbidden = isForbiddenError(list.query.error);
  const Heading = headingLevel;
  const headingClass = headingLevel === 'h1' ? 'text-h2' : 'text-subtitle-l';

  const move = (index: number, direction: -1 | 1) => {
    const ids = items.map((item) => item.id);
    const target = index + direction;
    const current = ids[index];
    const other = ids[target];
    if (current === undefined || other === undefined) return;
    ids[index] = other;
    ids[target] = current;
    list.reorder.mutate(ids);
  };

  const columns: DataTableColumn<TItem>[] = [
    {
      id: 'position',
      header: tc('position'),
      cell: (row) => items.indexOf(row) + 1,
      cellClassName: 'w-12 tabular-nums text-muted-foreground',
    },
    ...config.columns.map((column) => ({
      id: column.id,
      header: t(`columns.${column.id}`),
      cell: (row: TItem) => column.render(row, { locale, t }),
      cellClassName: column.className,
    })),
    {
      id: 'actions',
      header: <span className="sr-only">{tc('actions')}</span>,
      align: 'right',
      cellClassName: 'whitespace-nowrap',
      cell: (row) => {
        const index = items.indexOf(row);
        const name = config.getLabel(row, locale);
        return (
          <div className="inline-flex items-center gap-1">
            <MoveButtons
              upLabel={tc('moveUp', { name })}
              downLabel={tc('moveDown', { name })}
              canMoveUp={index > 0}
              canMoveDown={index < items.length - 1}
              disabled={list.reorder.isPending}
              onMove={(direction) => move(index, direction)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={tc('editItem', { name })}
              onClick={() => setSheet({ mode: 'edit', item: row })}
            >
              {tc('edit')}
            </Button>
            {canDelete ? (
              <DeleteItemButton
                label={name}
                onConfirm={async () => {
                  await list.remove.mutateAsync(row.id);
                }}
              />
            ) : null}
          </div>
        );
      },
    },
  ];

  const addButton = canCreate ? (
    <Button type="button" onClick={() => setSheet({ mode: 'create' })}>
      <Plus className="size-4.5" aria-hidden="true" />
      <span>{t('add')}</span>
    </Button>
  ) : null;

  const editing = sheet?.mode === 'edit' ? sheet.item : null;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading className={`${headingClass} text-foreground`}>{t('title')}</Heading>
        {addButton}
      </div>
      {list.query.isError ? (
        <ErrorState
          title={forbidden ? tc('forbiddenTitle') : tc('errorTitle')}
          description={forbidden ? tc('forbiddenDescription') : tc('errorDescription')}
          retryLabel={tc('retry')}
          onRetry={forbidden ? undefined : () => void list.query.refetch()}
        />
      ) : !list.query.isPending && items.length === 0 ? (
        <EmptyState
          title={t('emptyTitle')}
          description={t('emptyDescription')}
          action={addButton}
        />
      ) : (
        <DataTable
          caption={t('title')}
          columns={columns}
          data={items}
          loading={list.query.isPending}
          loadingRows={6}
          getRowKey={(row) => row.id}
        />
      )}
      <ContentItemSheet
        open={sheet !== null}
        onOpenChange={(open) => {
          if (!open) setSheet(null);
        }}
        title={editing || !canCreate ? t('editTitle') : t('newTitle')}
        namespace={namespace}
        fields={config.fields}
        source={editing ? (config.toSource ? config.toSource(editing) : { ...editing }) : null}
        save={(payload) =>
          editing
            ? list.update.mutateAsync({ id: editing.id, payload })
            : list.create.mutateAsync(payload)
        }
      />
    </section>
  );
}
