'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import {
  attemptKeys,
  createAttempt,
  TIMER_CHOICES,
  type AttemptKind,
  type AttemptSource,
  type AttemptView,
  type CreateAttemptBody,
  type TimerChoice,
} from '@/entities/attempt';
import { ApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { useRouter } from '@/shared/i18n';
import { toastError } from '@/shared/lib';

export type UseStartAttemptOptions = {
  kind: AttemptKind;
  topicId?: string | undefined;
  source?: AttemptSource | undefined;
  retryOf?: string | undefined;
  defaultTimerMinutes?: TimerChoice | undefined;
  fixedTimerMinutes?: TimerChoice | undefined;
  includeTimer?: boolean | undefined;
  onStarted?: ((attempt: AttemptView) => void) | undefined;
};

export function useStartAttempt({
  kind,
  topicId,
  source,
  retryOf,
  defaultTimerMinutes = 30,
  fixedTimerMinutes,
  includeTimer = true,
  onStarted,
}: UseStartAttemptOptions) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations('practice');

  const [timerMinutes, setTimerMinutes] = useState<TimerChoice>(defaultTimerMinutes);
  const inFlightRef = useRef(false);

  useEffect(() => {
    return () => {
      inFlightRef.current = false;
    };
  }, []);

  const mutation = useMutation({
    mutationFn: createAttempt,
    onSuccess: (attempt) => {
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
          void toastError(t('errors.authRequired'));
          return;
        }
        if (error.status === 403 || error.code === 'PRO_REQUIRED') {
          void toastError(t('errors.proRequired'));
          return;
        }
        if (error.status === 429 || error.code === 'RATE_LIMITED') {
          void toastError(t('errors.rateLimited'));
          return;
        }
      }
      void toastError(t('errors.startFailed'));
    },
    onSettled: () => {
      inFlightRef.current = false;
    },
  });

  const handleTimerChange = (value: string) => {
    const parsed = Number(value);
    if ((TIMER_CHOICES as readonly number[]).includes(parsed)) {
      setTimerMinutes(parsed as TimerChoice);
    }
  };

  const buildPayload = (): CreateAttemptBody => {
    const resolvedTimer =
      fixedTimerMinutes !== undefined ? fixedTimerMinutes : includeTimer ? timerMinutes : undefined;
    return {
      kind,
      ...(topicId !== undefined ? { topicId } : {}),
      ...(source !== undefined ? { source } : {}),
      ...(retryOf !== undefined ? { retryOf } : {}),
      ...(resolvedTimer !== undefined ? { timerMinutes: resolvedTimer } : {}),
    };
  };

  const start = () => {
    if (inFlightRef.current || mutation.isPending) {
      return;
    }
    inFlightRef.current = true;
    mutation.mutate(buildPayload());
  };

  const startAsync = () => {
    if (inFlightRef.current || mutation.isPending) {
      return Promise.resolve(undefined);
    }
    inFlightRef.current = true;
    return mutation.mutateAsync(buildPayload());
  };

  return {
    timerMinutes,
    setTimerMinutes: handleTimerChange,
    start,
    startAsync,
    isPending: mutation.isPending,
  };
}
