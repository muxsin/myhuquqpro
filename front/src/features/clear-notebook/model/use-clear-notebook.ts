'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { clearNotebookTab, notebookKeys, type NotebookTab } from '@/entities/attempt';

export function useClearNotebook(tab: NotebookTab) {
  const queryClient = useQueryClient();
  const t = useTranslations('practice');

  const mutation = useMutation({
    mutationFn: () => clearNotebookTab(tab),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: notebookKeys.all });
    },
    onError: () => {
      toast.error(t('errors.actionFailed'));
    },
  });

  return {
    clearTab: () => mutation.mutateAsync(),
    isPending: mutation.isPending,
  };
}
