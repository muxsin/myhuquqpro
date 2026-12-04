'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  getNotebook,
  notebookKeys,
  removeWrongNotebookQuestion,
  unsaveNotebookQuestion,
  type NotebookResponse,
  type NotebookTab,
} from '@/entities/attempt';

export function useNotebook(initialTab: NotebookTab = 'wrong') {
  const queryClient = useQueryClient();
  const t = useTranslations('practice');
  const [tab, setTab] = useState<NotebookTab>(initialTab);

  const query = useQuery<NotebookResponse>({
    queryKey: notebookKeys.tab(tab),
    queryFn: ({ signal }) => getNotebook(tab, { signal }),
  });

  const removeMutation = useMutation({
    mutationFn: async (questionId: string): Promise<void> => {
      if (tab === 'wrong') {
        await removeWrongNotebookQuestion(questionId);
      } else {
        await unsaveNotebookQuestion(questionId);
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: notebookKeys.all });
    },
    onError: () => {
      toast.error(t('errors.actionFailed'));
    },
  });

  return {
    tab,
    setTab,
    items: query.data?.items ?? [],
    counts: query.data?.counts ?? { wrong: 0, saved: 0 },
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    removeItem: (questionId: string) => removeMutation.mutate(questionId),
    removingQuestionId: removeMutation.isPending ? removeMutation.variables : null,
  };
}
