'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { attemptKeys, createAttempt } from '@/entities/attempt';
import { ApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { useRouter } from '@/shared/i18n';
import { toastError } from '@/shared/lib';

export function useStartLegalEnTest() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations('legalEnglish');
  const inFlightRef = useRef(false);

  useEffect(() => {
    return () => {
      inFlightRef.current = false;
    };
  }, []);

  const mutation = useMutation({
    mutationFn: () => createAttempt({ kind: 'legal_en' }),
    onSuccess: (attempt) => {
      queryClient.setQueryData(attemptKeys.detail(attempt.id), attempt);
      void queryClient.invalidateQueries({ queryKey: attemptKeys.active() });
      router.push(ROUTES.testAttempt(attempt.id));
    },
    onError: (error) => {
      if (error instanceof ApiError && (error.status === 429 || error.code === 'RATE_LIMITED')) {
        void toastError(t('rateLimitedError'));
        return;
      }
      void toastError(t('startTestError'));
    },
    onSettled: () => {
      inFlightRef.current = false;
    },
  });

  const start = () => {
    if (inFlightRef.current || mutation.isPending) {
      return;
    }
    inFlightRef.current = true;
    mutation.mutate();
  };

  return {
    start,
    isPending: mutation.isPending,
  };
}
