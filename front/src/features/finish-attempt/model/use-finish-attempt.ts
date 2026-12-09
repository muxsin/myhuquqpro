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
import { certificateKeys } from '@/entities/certificate';
import { courseKeys } from '@/entities/course-progress';
import { duelKeys } from '@/entities/duel';
import { sessionKeys } from '@/entities/session';
import { ApiError } from '@/shared/api';
import { COURSE_S2_PASS_PERCENT, COURSE_S3_PASS_PERCENT, ROUTES } from '@/shared/config';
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
      void queryClient.invalidateQueries({ queryKey: courseKeys.all });
      void queryClient.invalidateQueries({ queryKey: certificateKeys.all });
      if (finishedAttempt.kind === 'duel') {
        void queryClient.invalidateQueries({
          queryKey: duelKeys.all,
          ...(!onFinished ? { refetchType: 'none' as const } : {}),
        });
      }

      if (finishedAttempt.kind === 'course_s2') {
        if ((finishedAttempt.percent ?? 0) >= COURSE_S2_PASS_PERCENT) {
          toast.success(t('courseStage2Passed'));
        } else {
          toast.info(t('courseStage2NotPassed'));
        }
      } else if (finishedAttempt.kind === 'course_s3') {
        if (
          finishedAttempt.certificateCode ||
          (finishedAttempt.percent ?? 0) >= COURSE_S3_PASS_PERCENT
        ) {
          toast.success(t('courseStage3Passed'));
        } else {
          toast.info(t('courseStage3NotPassed'));
        }
      }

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
