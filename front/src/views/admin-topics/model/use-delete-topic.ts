'use client';

import { useTranslations } from 'next-intl';
import { useAdminTopicMutations } from '@/entities/admin-topic';
import { getApiErrorKind } from '@/shared/api';
import { toast } from '@/shared/ui';

export function useDeleteTopic(id: string) {
  const t = useTranslations('admin.topics.delete');
  const { remove } = useAdminTopicMutations();

  return {
    isPending: remove.isPending,
    confirm: async () => {
      try {
        await remove.mutateAsync(id);
        toast.success(t('done'));
      } catch (error) {
        const kind = getApiErrorKind(error);
        if (kind === 'conflict') toast.error(t('errors.conflict'));
        else if (kind === 'forbidden') toast.error(t('errors.forbidden'));
        else toast.error(kind === 'network' ? t('errors.network') : t('errors.generic'));
        throw error;
      }
    },
  };
}
