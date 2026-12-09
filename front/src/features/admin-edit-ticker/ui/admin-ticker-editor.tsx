'use client';

import { useTranslations } from 'next-intl';
import { isForbiddenError } from '@/shared/api';
import { ErrorState, Skeleton } from '@/shared/ui';
import { linesToDrafts } from '../model/ticker-draft';
import { useTicker } from '../model/use-ticker';
import { TickerForm } from './ticker-form';

export function AdminTickerEditor() {
  const t = useTranslations('admin.ticker');
  const { query, save, reset } = useTicker();
  const forbidden = isForbiddenError(query.error);

  return (
    <section className="flex flex-col gap-4">
      <div className="grid gap-1">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
        <p className="text-body2-s text-muted-foreground">{t('description')}</p>
      </div>
      {query.isError ? (
        <ErrorState
          title={forbidden ? t('forbiddenTitle') : t('errorTitle')}
          description={forbidden ? t('forbiddenDescription') : t('errorDescription')}
          retryLabel={t('retry')}
          onRetry={forbidden ? undefined : () => void query.refetch()}
        />
      ) : query.isPending ? (
        <div className="grid gap-4" aria-hidden="true">
          <Skeleton className="h-60 w-full" />
          <Skeleton className="h-60 w-full" />
        </div>
      ) : (
        <TickerForm
          key={query.dataUpdatedAt}
          initial={linesToDrafts(query.data)}
          save={(lines) => save.mutateAsync(lines)}
          reset={async () => {
            await reset.mutateAsync();
          }}
          resetting={reset.isPending}
        />
      )}
    </section>
  );
}
