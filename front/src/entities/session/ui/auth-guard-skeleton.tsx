'use client';

import { useTranslations } from 'next-intl';
import { Skeleton } from '@/shared/ui';

export function AuthGuardSkeleton() {
  const t = useTranslations('common');

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={t('loading')}
      className="mx-auto w-full max-w-content space-y-4 py-8"
    >
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-40 w-full rounded-card" />
    </div>
  );
}
