'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  attemptKeys,
  finishAttempt,
  leaderboardKeys,
  notebookKeys,
  resultsKeys,
  useAttemptPositionStore,
  type AttemptView,
} from '@/entities/attempt';
import { sessionKeys } from '@/entities/session';
import { ApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { useRouter } from '@/shared/i18n';

export type UseFinishAttemptOptions = {
  attemptId: string;
  onFinished?: ((attempt: AttemptView) => void) | undefined;
};

export function useFinishAttempt({ attemptId, onFinished }: UseFinishAttemptOptions) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const clearPosition = useAttemptPositionStore((state) => state.clearPosition);
  const t = useTranslations('practice');

  const mutation = useMutation({
    mutationFn: () => finishAttempt(attemptId),
    onSuccess: (finishedAttempt) => {
      queryClient.setQueryData(attemptKeys.detail(attemptId), finishedAttempt);
      clearPosition(attemptId);
      void queryClient.invalidateQueries({ queryKey: attemptKeys.active() });
      void queryClient.invalidateQueries({ queryKey: sessionKeys.me() });
      void queryClient.invalidateQueries({ queryKey: leaderboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: resultsKeys.all });
      void queryClient.invalidateQueries({ queryKey: notebookKeys.all });

      if (onFinished) {
        onFinished(finishedAttempt);
      } else {
        router.replace(ROUTES.result(attemptId));
      }
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        toast.error(t('errors.conflictExpired'));
        return;
      }
      toast.error(t('errors.finishFailed'));
    },
  });

  return {
    finish: () => mutation.mutateAsync(),
    isPending: mutation.isPending,
  };
}
