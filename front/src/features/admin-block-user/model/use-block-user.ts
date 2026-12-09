'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { adminUserKeys, type AdminUser } from '@/entities/admin-user';
import { getApiErrorKind } from '@/shared/api';
import { toast } from '@/shared/ui';
import { blockAdminUser, unblockAdminUser } from '../api/block-user-api';

export function useBlockUser(user: AdminUser) {
  const t = useTranslations('admin.users.block');
  const queryClient = useQueryClient();
  const blocking = user.status === 'active';

  const mutation = useMutation({
    mutationFn: () => (blocking ? blockAdminUser(user.id) : unblockAdminUser(user.id)),
    onSuccess: async () => {
      toast.success(blocking ? t('blocked') : t('unblocked'));
      await queryClient.invalidateQueries({ queryKey: adminUserKeys.all });
    },
    onError: async (error) => {
      const kind = getApiErrorKind(error);
      if (kind === 'conflict') {
        toast.error(t('errors.conflict'));
        await queryClient.invalidateQueries({ queryKey: adminUserKeys.all });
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
    blocking,
    isPending: mutation.isPending,
    confirm: async () => {
      await mutation.mutateAsync();
    },
  };
}
