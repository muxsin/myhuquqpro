'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { isForbiddenError } from '@/shared/api';
import { pickI18nText } from '@/shared/lib';
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  type DataTableColumn,
} from '@/shared/ui';
import type { LandingPage } from '../model/landing-fields';
import { useLandingPages } from '../model/use-landing-pages';
import { LandingPageForm } from './landing-page-form';

export function AdminLandingList() {
  const t = useTranslations('admin.landingPages');
  const tc = useTranslations('admin.content');
  const locale = useLocale();
  const format = useFormatter();
  const { query, update } = useLandingPages();
  const [editing, setEditing] = useState<LandingPage | null>(null);

  const items = query.data ?? [];
  const forbidden = isForbiddenError(query.error);

  const columns: DataTableColumn<LandingPage>[] = [
    {
      id: 'slug',
      header: t('columns.slug'),
      cell: (row) => row.slug,
      cellClassName: 'max-w-64 truncate',
    },
    {
      id: 'title',
      header: t('columns.title'),
      cell: (row) => pickI18nText(row.title, locale),
      cellClassName: 'max-w-80 truncate',
    },
    {
      id: 'updated',
      header: t('columns.updated'),
      cell: (row) =>
        format.dateTime(new Date(row.updatedAt), {
          dateStyle: 'medium',
          timeZone: 'Asia/Tashkent',
        }),
      cellClassName: 'whitespace-nowrap tabular-nums',
    },
    {
      id: 'actions',
      header: <span className="sr-only">{tc('actions')}</span>,
      align: 'right',
      cell: (row) => (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={tc('editItem', { name: row.slug })}
          onClick={() => setEditing(row)}
        >
          {tc('edit')}
        </Button>
      ),
    },
  ];

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-h2 text-foreground">{t('title')}</h1>
      {query.isError ? (
        <ErrorState
          title={forbidden ? tc('forbiddenTitle') : tc('errorTitle')}
          description={forbidden ? tc('forbiddenDescription') : tc('errorDescription')}
          retryLabel={tc('retry')}
          onRetry={forbidden ? undefined : () => void query.refetch()}
        />
      ) : !query.isPending && items.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <DataTable
          caption={t('title')}
          columns={columns}
          data={items}
          loading={query.isPending}
          loadingRows={6}
          getRowKey={(row) => row.slug}
        />
      )}
      <Sheet open={editing !== null} onOpenChange={(open) => (open ? undefined : setEditing(null))}>
        <SheetContent closeLabel={tc('close')} size="wide" className="overflow-y-auto">
          {editing ? (
            <>
              <SheetHeader>
                <SheetTitle>{t('editTitle')}</SheetTitle>
                <SheetDescription>{editing.slug}</SheetDescription>
              </SheetHeader>
              <LandingPageForm
                page={editing}
                save={(payload) => update.mutateAsync({ slug: editing.slug, payload })}
                onSaved={() => setEditing(null)}
                onCancel={() => setEditing(null)}
              />
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </section>
  );
}
