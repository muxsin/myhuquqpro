'use client';

import { useTranslations } from 'next-intl';
import { useAdminLectureMutations } from '@/entities/admin-lecture';
import { getApiErrorKind } from '@/shared/api';
import { toast } from '@/shared/ui';

export function useReorderLectures(topicId: string) {
  const t = useTranslations('admin.lectures.reorder');
  const { reorder } = useAdminLectureMutations();

  return {
    isPending: reorder.isPending,
    apply: async (ids: readonly string[]) => {
      try {
        await reorder.mutateAsync({ topicId, ids });
      } catch (error) {
        const kind = getApiErrorKind(error);
        if (kind === 'validation' || kind === 'conflict') toast.error(t('errors.stale'));
        else toast.error(kind === 'network' ? t('errors.network') : t('errors.generic'));
      }
    },
  };
}
