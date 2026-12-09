'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  ADMIN_PRO_CODES_PAGE_SIZE,
  useAdminProCodes,
  type ProCodeState,
} from '@/entities/pro-code';
import { CreateProCodeButton } from '@/features/admin-create-pro-code';
import { isForbiddenError } from '@/shared/api';
import { DataTablePagination, EmptyState, ErrorState, SelectField } from '@/shared/ui';
import { AdminProCodesTable } from './admin-pro-codes-table';

type StateFilter = 'all' | ProCodeState;

export function AdminProCodesView() {
  const t = useTranslations('admin.proCodes');
  const [state, setState] = useState<StateFilter>('all');
  const [page, setPage] = useState(1);

  const codes = useAdminProCodes({
    status: state === 'all' ? undefined : state,
    page,
    size: ADMIN_PRO_CODES_PAGE_SIZE,
  });
  const forbidden = isForbiddenError(codes.error);
  const items = codes.data?.items ?? [];

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
        <CreateProCodeButton />
      </div>
      <SelectField
        className="max-w-xs"
        label={t('stateFilter')}
        value={state}
        onValueChange={(value) => {
          setState(value as StateFilter);
          setPage(1);
        }}
        options={[
          { value: 'all', label: t('filterAll') },
          { value: 'active', label: t('state.active') },
          { value: 'used', label: t('state.used') },
          { value: 'expired', label: t('state.expired') },
          { value: 'revoked', label: t('state.revoked') },
        ]}
      />
      {codes.isError ? (
        <ErrorState
          title={forbidden ? t('forbiddenTitle') : t('errorTitle')}
          description={forbidden ? t('forbiddenDescription') : t('errorDescription')}
          retryLabel={t('retry')}
          onRetry={forbidden ? undefined : () => void codes.refetch()}
        />
      ) : !codes.isPending && items.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <>
          <AdminProCodesTable items={items} loading={codes.isPending} />
          <DataTablePagination
            page={page}
            pageSize={ADMIN_PRO_CODES_PAGE_SIZE}
            total={codes.data?.total ?? 0}
            onPageChange={setPage}
            previousLabel={t('previous')}
            nextLabel={t('next')}
          />
        </>
      )}
    </section>
  );
}
