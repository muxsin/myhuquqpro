'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { attemptKeys, toggleAttemptFlag, type AttemptView } from '@/entities/attempt';
import { ApiError } from '@/shared/api';

export type UseToggleFlagOptions = {
  attemptId: string;
  position: number;
};

export function useToggleFlag({ attemptId, position }: UseToggleFlagOptions) {
  const queryClient = useQueryClient();
  const t = useTranslations('practice');

  const mutation = useMutation({
    mutationFn: () => toggleAttemptFlag(attemptId, { position }),
    onSuccess: (result) => {
      queryClient.setQueryData<AttemptView | undefined>(attemptKeys.detail(attemptId), (prev) => {
        if (!prev) {
          return prev;
        }
        return {
          ...prev,
          items: prev.items.map((item) =>
            item.position === result.position ? { ...item, flagged: result.flagged } : item,
          ),
        };
      });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        toast.error(t('errors.conflictExpired'));
        return;
      }
      toast.error(t('errors.actionFailed'));
    },
  });

  return {
    toggle: () => mutation.mutate(),
    isPending: mutation.isPending,
  };
}
