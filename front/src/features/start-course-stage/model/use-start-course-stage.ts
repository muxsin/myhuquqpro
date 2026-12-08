'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { attemptKeys, createAttempt, type AttemptView } from '@/entities/attempt';
import { ApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { useRouter } from '@/shared/i18n';

export type CourseStageKind = 'course_s2' | 'course_s3';

export type UseStartCourseStageOptions = {
  kind: CourseStageKind;
  topicId: string;
  onStarted?: ((attempt: AttemptView) => void) | undefined;
};

export function useStartCourseStage({ kind, topicId, onStarted }: UseStartCourseStageOptions) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations('course');
  const inFlightRef = useRef(false);
  const [profileNameRequired, setProfileNameRequired] = useState(false);

  useEffect(() => {
    return () => {
      inFlightRef.current = false;
    };
  }, []);

  const mutation = useMutation({
    mutationFn: () => createAttempt({ kind, topicId }),
    onSuccess: (attempt) => {
      setProfileNameRequired(false);
      queryClient.setQueryData(attemptKeys.detail(attempt.id), attempt);
      void queryClient.invalidateQueries({ queryKey: attemptKeys.active() });
      if (onStarted) {
        onStarted(attempt);
      } else {
        router.push(ROUTES.testAttempt(attempt.id));
      }
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          toast.error(t('errors.authRequired'));
          return;
        }
        if (error.status === 403 || error.code === 'STAGE_LOCKED') {
          toast.error(kind === 'course_s2' ? t('errors.stage2Locked') : t('errors.stage3Locked'));
          return;
        }
        if (error.status === 409 || error.code === 'PROFILE_NAME_REQUIRED') {
          setProfileNameRequired(true);
          toast.error(t('errors.profileNameRequired'));
          return;
        }
        if (error.status === 429 || error.code === 'RATE_LIMITED') {
          toast.error(t('errors.rateLimited'));
          return;
        }
      }
      toast.error(t('errors.startStageFailed'));
    },
    onSettled: () => {
      inFlightRef.current = false;
    },
  });

  const start = () => {
    if (inFlightRef.current || mutation.isPending) {
      return;
    }
    setProfileNameRequired(false);
    inFlightRef.current = true;
    mutation.mutate();
  };

  return {
    start,
    isPending: mutation.isPending,
    profileNameRequired,
  };
}
