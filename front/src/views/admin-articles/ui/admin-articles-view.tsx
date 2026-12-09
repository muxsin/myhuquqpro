'use client';

import { FilePlus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  ADMIN_ARTICLES_PAGE_SIZE,
  useAdminArticles,
  type AdminArticleStatus,
} from '@/entities/article';
import { isForbiddenError } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import {
  Button,
  DataTablePagination,
  EmptyState,
  ErrorState,
  SearchInput,
  SegmentedControl,
} from '@/shared/ui';
import { AdminArticlesTable } from './admin-articles-table';

type StatusFilter = 'all' | AdminArticleStatus;

export function AdminArticlesView() {
  const t = useTranslations('admin.articles');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const articles = useAdminArticles({
    status: status === 'all' ? undefined : status,
    q: search.trim() || undefined,
    page,
    size: ADMIN_ARTICLES_PAGE_SIZE,
  });
  const forbidden = isForbiddenError(articles.error);
  const items = articles.data?.items ?? [];

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
        <Button asChild>
          <Link href={ROUTES.adminArticleNew}>
            <FilePlus className="size-4.5" aria-hidden="true" />
            <span>{t('new')}</span>
          </Link>
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl<StatusFilter>
          aria-label={t('statusFilter')}
          value={status}
          onValueChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          options={[
            { value: 'all', label: t('status.all') },
            { value: 'draft', label: t('status.draft') },
            { value: 'published', label: t('status.published') },
          ]}
        />
        <SearchInput
          className="max-w-sm"
          aria-label={t('search')}
          placeholder={t('search')}
          clearLabel={t('clearSearch')}
          onSearch={(value) => {
            setSearch(value);
            setPage(1);
          }}
        />
      </div>
      {articles.isError ? (
        <ErrorState
          title={forbidden ? t('forbiddenTitle') : t('errorTitle')}
          description={forbidden ? t('forbiddenDescription') : t('errorDescription')}
          retryLabel={t('retry')}
          onRetry={forbidden ? undefined : () => void articles.refetch()}
        />
      ) : !articles.isPending && items.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <>
          <AdminArticlesTable items={items} loading={articles.isPending} />
          <DataTablePagination
            page={page}
            pageSize={ADMIN_ARTICLES_PAGE_SIZE}
            total={articles.data?.total ?? 0}
            onPageChange={setPage}
            previousLabel={t('previous')}
            nextLabel={t('next')}
          />
        </>
      )}
    </section>
  );
}
