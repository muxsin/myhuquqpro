'use client';

import { Plus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import {
  ADMIN_QUESTIONS_PAGE_SIZE,
  QUESTION_WRITABLE_BANKS,
  useAdminQuestions,
  type WritableQuestionBank,
} from '@/entities/admin-question';
import { useAdminTopics } from '@/entities/admin-topic';
import { EditQuestionSheet, type QuestionFormTarget } from '@/features/admin-edit-question';
import { ExportQuestionsButton } from '@/features/admin-export-questions';
import { ImportQuestionsButton } from '@/features/admin-import-questions';
import { isForbiddenError } from '@/shared/api';
import { pickI18nText } from '@/shared/lib';
import { Button, DataTablePagination, EmptyState, ErrorState } from '@/shared/ui';
import { ALL, useQuestionFilters } from '../model/use-question-filters';
import { AdminQuestionsFilters } from './admin-questions-filters';
import { AdminQuestionsTable } from './admin-questions-table';

export function AdminQuestionsView() {
  const t = useTranslations('admin.questions');
  const locale = useLocale();
  const filters = useQuestionFilters();
  const questions = useAdminQuestions(filters.query);
  const topics = useAdminTopics();
  const [target, setTarget] = useState<QuestionFormTarget | null>(null);

  const topicItems = useMemo(() => topics.data?.items ?? [], [topics.data]);
  const topicNames = useMemo(
    () => new Map(topicItems.map((topic) => [topic.id, pickI18nText(topic.name, locale)])),
    [topicItems, locale],
  );
  const topicOptions = useMemo(
    () => topicItems.map((topic) => ({ value: topic.id, label: pickI18nText(topic.name, locale) })),
    [topicItems, locale],
  );

  const forbidden = isForbiddenError(questions.error);
  const items = questions.data?.items ?? [];
  const exportBank = (QUESTION_WRITABLE_BANKS as readonly string[]).includes(filters.bank)
    ? (filters.bank as WritableQuestionBank)
    : undefined;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <ImportQuestionsButton />
          <ExportQuestionsButton
            query={{
              topic: filters.topic === ALL ? undefined : filters.topic,
              bank: exportBank,
            }}
          />
          <Button onClick={() => setTarget({ kind: 'create' })}>
            <Plus className="size-4.5" aria-hidden="true" />
            <span>{t('create')}</span>
          </Button>
        </div>
      </div>
      <AdminQuestionsFilters
        topics={topicItems}
        topic={filters.topic}
        bank={filters.bank}
        type={filters.type}
        active={filters.active}
        onTopic={filters.setTopic}
        onBank={filters.setBank}
        onType={filters.setType}
        onActive={filters.setActive}
        onSearch={filters.setSearch}
      />
      {questions.isError ? (
        <ErrorState
          title={forbidden ? t('forbiddenTitle') : t('errorTitle')}
          description={forbidden ? t('forbiddenDescription') : t('errorDescription')}
          retryLabel={t('retry')}
          onRetry={forbidden ? undefined : () => void questions.refetch()}
        />
      ) : !questions.isPending && items.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <>
          <AdminQuestionsTable
            items={items}
            loading={questions.isPending}
            topicNames={topicNames}
            onEdit={(question) => setTarget({ kind: 'edit', question })}
          />
          <DataTablePagination
            page={filters.page}
            pageSize={ADMIN_QUESTIONS_PAGE_SIZE}
            total={questions.data?.total ?? 0}
            onPageChange={filters.setPage}
            previousLabel={t('previous')}
            nextLabel={t('next')}
          />
        </>
      )}
      <EditQuestionSheet
        target={target}
        topicOptions={topicOptions}
        defaultTopicId={filters.topic === ALL ? (topicItems[0]?.id ?? '') : filters.topic}
        onClose={() => setTarget(null)}
      />
    </section>
  );
}
