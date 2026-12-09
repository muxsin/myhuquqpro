'use client';

import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAdminTopics } from '@/entities/admin-topic';
import { isForbiddenError } from '@/shared/api';
import { Button, EmptyState, ErrorState } from '@/shared/ui';
import { AdminTopicsTable } from './admin-topics-table';
import { TopicFormSheet, type TopicFormTarget } from './topic-form-sheet';

export function AdminTopicsView() {
  const t = useTranslations('admin.topics');
  const topics = useAdminTopics();
  const [target, setTarget] = useState<TopicFormTarget | null>(null);
  const forbidden = isForbiddenError(topics.error);
  const items = topics.data?.items ?? [];
  const nextSort = items.reduce((max, topic) => Math.max(max, topic.sort), 0) + 1;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
        <Button onClick={() => setTarget({ kind: 'create' })}>
          <Plus className="size-4.5" aria-hidden="true" />
          <span>{t('create')}</span>
        </Button>
      </div>
      {topics.isError ? (
        <ErrorState
          title={forbidden ? t('forbiddenTitle') : t('errorTitle')}
          description={forbidden ? t('forbiddenDescription') : t('errorDescription')}
          retryLabel={t('retry')}
          onRetry={forbidden ? undefined : () => void topics.refetch()}
        />
      ) : !topics.isPending && items.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <AdminTopicsTable
          items={items}
          loading={topics.isPending}
          onEdit={(topic) => setTarget({ kind: 'edit', topic })}
        />
      )}
      <TopicFormSheet target={target} nextSort={nextSort} onClose={() => setTarget(null)} />
    </section>
  );
}
