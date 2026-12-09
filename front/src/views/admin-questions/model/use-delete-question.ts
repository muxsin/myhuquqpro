'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { adminTopicKeys } from '@/entities/admin-topic';
import { useAdminQuestionMutations } from '@/entities/admin-question';
import { getApiErrorKind } from '@/shared/api';
import { toast } from '@/shared/ui';

export function useDeleteQuestion(id: string) {
  const t = useTranslations('admin.questions.delete');
  const queryClient = useQueryClient();
  const { remove } = useAdminQuestionMutations();

  return {
    isPending: remove.isPending,
    confirm: async () => {
      try {
        await remove.mutateAsync(id);
        await queryClient.invalidateQueries({ queryKey: adminTopicKeys.all });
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
