'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { attemptKeys } from '@/entities/attempt';
import { createDuel, duelKeys, type CreateDuelResponse, type DuelMode } from '@/entities/duel';
import { ApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { useRouter } from '@/shared/i18n';

export type UseCreateDuelOptions = {
  mode?: DuelMode | undefined;
  onSuccess?: ((data: CreateDuelResponse) => void) | undefined;
};

export function useCreateDuel(options: UseCreateDuelOptions = {}) {
  const mode: DuelMode = options.mode ?? 'link';
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations('duel');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (requestedMode: DuelMode) => createDuel({ mode: requestedMode }),
    onSuccess: (data) => {
      setErrorMessage(null);
      const isNavigating = !options.onSuccess;
      void queryClient.invalidateQueries({
        queryKey: duelKeys.all,
        ...(isNavigating ? { refetchType: 'none' as const } : {}),
      });
      void queryClient.invalidateQueries({
        queryKey: attemptKeys.active(),
        ...(isNavigating ? { refetchType: 'none' as const } : {}),
      });
      if (options.onSuccess) {
        options.onSuccess(data);
      } else if (data.attemptId) {
        router.push(ROUTES.testAttempt(data.attemptId));
      } else {
        router.push(ROUTES.duelRoom(data.slug));
      }
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          setErrorMessage(t('errors.authRequired'));
          return;
        }
        if (error.status === 409) {
          setErrorMessage(t('errors.alreadyInLiveDuel'));
          return;
        }
        if (error.status === 429) {
          setErrorMessage(t('errors.rateLimited'));
          return;
        }
        if (error.status === 503) {
          setErrorMessage(t('errors.liveUnavailable'));
          return;
        }
        if (error.code === 'NETWORK_ERROR') {
          setErrorMessage(t('errors.network'));
          return;
        }
      }
      setErrorMessage(t('errors.createFailed'));
    },
  });

  const handleCreate = () => {
    setErrorMessage(null);
    mutation.mutate(mode);
  };

  return {
    create: handleCreate,
    isPending: mutation.isPending,
    errorMessage,
  };
}
