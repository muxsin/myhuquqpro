'use client';

import { useTranslations } from 'next-intl';
import { useAdminQuestionMutations } from '@/entities/admin-question';
import { getApiErrorKind } from '@/shared/api';
import { toast } from '@/shared/ui';

export function useDeleteQuestion(id: string) {
  const t = useTranslations('admin.questions.delete');
  const { remove } = useAdminQuestionMutations();

  return {
    isPending: remove.isPending,
    confirm: async () => {
      try {
        await remove.mutateAsync(id);
        toast.success(t('done'));
      } catch (error) {
        const kind = getApiErrorKind(error);
        if (kind === 'forbidden') toast.error(t('errors.forbidden'));
        else toast.error(kind === 'network' ? t('errors.network') : t('errors.generic'));
        throw error;
      }
    },
  };
}
