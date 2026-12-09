'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAuditLog, type AuditEntry, type AuditLogFilters } from '@/entities/audit-entry';
import { isForbiddenError } from '@/shared/api';
import { Button, EmptyState, ErrorState } from '@/shared/ui';
import { AuditDetailSheet } from './audit-detail-sheet';
import { AuditFilters } from './audit-filters';
import { AuditTable } from './audit-table';

export function AdminAuditLogView() {
  const t = useTranslations('admin.auditLog');
  const [filters, setFilters] = useState<AuditLogFilters>({});
  const [selected, setSelected] = useState<AuditEntry | null>(null);
  const log = useAuditLog(filters);

  const forbidden = isForbiddenError(log.error);

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-h2 text-foreground">{t('title')}</h1>
      <AuditFilters applied={filters} onApply={setFilters} />
      {log.isError ? (
        <ErrorState
          title={forbidden ? t('forbiddenTitle') : t('errorTitle')}
          description={forbidden ? t('forbiddenDescription') : t('errorDescription')}
          retryLabel={t('retry')}
          onRetry={forbidden ? undefined : () => void log.refetch()}
        />
      ) : !log.isPending && log.items.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <>
          <AuditTable items={log.items} loading={log.isPending} onSelect={setSelected} />
          {log.hasNextPage ? (
            <div className="flex justify-center">
              <Button
                variant="outline"
                loading={log.isFetchingNextPage}
                onClick={() => void log.fetchNextPage()}
              >
                {t('loadMore')}
              </Button>
            </div>
          ) : null}
        </>
      )}
      <AuditDetailSheet entry={selected} onClose={() => setSelected(null)} />
    </section>
  );
}
