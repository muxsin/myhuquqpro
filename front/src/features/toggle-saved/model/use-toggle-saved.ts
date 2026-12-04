'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { notebookKeys, saveNotebookQuestion, unsaveNotebookQuestion } from '@/entities/attempt';
import { useSession } from '@/entities/session';

export type UseToggleSavedOptions = {
  questionId: string;
  initialSaved?: boolean | undefined;
  onToggled?: ((saved: boolean) => void) | undefined;
};

export function useToggleSaved({
  questionId,
  initialSaved = false,
  onToggled,
}: UseToggleSavedOptions) {
  const queryClient = useQueryClient();
  const { user } = useSession();
  const t = useTranslations('practice');

  const [isSaved, setIsSaved] = useState(initialSaved);
  const [guestPromptOpen, setGuestPromptOpen] = useState(false);

  const mutation = useMutation({
    mutationFn: (nextSaved: boolean) =>
      nextSaved ? saveNotebookQuestion(questionId) : unsaveNotebookQuestion(questionId),
    onSuccess: (result) => {
      setIsSaved(result.saved);
      onToggled?.(result.saved);
      void queryClient.invalidateQueries({ queryKey: notebookKeys.all });
    },
    onError: () => {
      toast.error(t('errors.actionFailed'));
    },
  });

  const toggle = () => {
    if (!user) {
      setGuestPromptOpen(true);
      return;
    }
    mutation.mutate(!isSaved);
  };

  return {
    isSaved,
    guestPromptOpen,
    setGuestPromptOpen,
    toggle,
    isPending: mutation.isPending,
  };
}
