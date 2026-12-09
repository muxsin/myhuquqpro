'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { proCodeKeys } from '@/entities/pro-code';
import { getApiErrorKind } from '@/shared/api';
import { toast } from '@/shared/ui';
import { revokeAdminProCode } from '../api/revoke-pro-code-api';

export function useRevokeProCode(id: string) {
  const t = useTranslations('admin.proCodes.revoke');
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () => revokeAdminProCode(id),
    onSuccess: async () => {
      toast.success(t('done'));
      await queryClient.invalidateQueries({ queryKey: proCodeKeys.all });
    },
    onError: async (error) => {
      const kind = getApiErrorKind(error);
      if (kind === 'conflict') {
        toast.error(t('errors.conflict'));
        await queryClient.invalidateQueries({ queryKey: proCodeKeys.all });
        return;
      }
      if (kind === 'forbidden') {
        toast.error(t('errors.forbidden'));
        return;
      }
      toast.error(kind === 'network' ? t('errors.network') : t('errors.generic'));
    },
  });

  return {
    isPending: mutation.isPending,
    confirm: async () => {
      await mutation.mutateAsync();
    },
  };
}
