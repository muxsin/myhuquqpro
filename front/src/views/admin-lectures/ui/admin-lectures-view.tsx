'use client';

import { Plus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAdminLectures } from '@/entities/admin-lecture';
import { useAdminTopics } from '@/entities/admin-topic';
import { isForbiddenError } from '@/shared/api';
import { pickI18nText } from '@/shared/lib';
import { Button, EmptyState, ErrorState, SelectField, Skeleton } from '@/shared/ui';
import { moveId } from '../model/lecture-form';
import { useReorderLectures } from '../model/use-reorder-lectures';
import { AdminLecturesTable } from './admin-lectures-table';
import { LectureFormSheet, type LectureFormTarget } from './lecture-form-sheet';

export function AdminLecturesView() {
  const t = useTranslations('admin.lectures');
  const locale = useLocale();
  const topics = useAdminTopics();
  const [selected, setSelected] = useState('');
  const [target, setTarget] = useState<LectureFormTarget | null>(null);

  const topicItems = topics.data?.items ?? [];
  const topicId = selected || topicItems[0]?.id || '';
  const lectures = useAdminLectures(topicId);
  const reorder = useReorderLectures(topicId);
  const items = lectures.data ?? [];

  const loadError = topics.error ?? lectures.error;
  const isError = topics.isError || lectures.isError;
  const forbidden = isForbiddenError(loadError);

  const handleMove = (index: number, delta: -1 | 1) => {
    void reorder.apply(
      moveId(
        items.map((item) => item.id),
        index,
        delta,
      ),
    );
  };

  const retry = () => {
    if (topics.isError) void topics.refetch();
    if (lectures.isError) void lectures.refetch();
  };

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
        <Button disabled={topicId === ''} onClick={() => setTarget({ kind: 'create' })}>
          <Plus className="size-4.5" aria-hidden="true" />
          <span>{t('create')}</span>
        </Button>
      </div>
      {topics.isPending ? (
        <Skeleton className="h-12 w-full max-w-xs" />
      ) : (
        <SelectField
          className="max-w-xs"
          label={t('topicFilter')}
          value={topicId}
          onValueChange={setSelected}
          options={topicItems.map((topic) => ({
            value: topic.id,
            label: pickI18nText(topic.name, locale),
          }))}
        />
      )}
      {isError ? (
        <ErrorState
          title={forbidden ? t('forbiddenTitle') : t('errorTitle')}
          description={forbidden ? t('forbiddenDescription') : t('errorDescription')}
          retryLabel={t('retry')}
          onRetry={forbidden ? undefined : retry}
        />
      ) : !topics.isPending && topicId === '' ? (
        <EmptyState title={t('noTopicsTitle')} description={t('noTopicsDescription')} />
      ) : !topics.isPending && !lectures.isPending && items.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <AdminLecturesTable
          items={items}
          loading={topics.isPending || lectures.isPending}
          busy={reorder.isPending}
          onEdit={(id) => setTarget({ kind: 'edit', id })}
          onMove={handleMove}
        />
      )}
      <LectureFormSheet topicId={topicId} target={target} onClose={() => setTarget(null)} />
    </section>
  );
}
