'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { attemptKeys } from '@/entities/attempt';
import { duelKeys, joinDuel, type JoinDuelResponse } from '@/entities/duel';
import { ApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { useRouter } from '@/shared/i18n';

export type UseJoinDuelOptions = {
  slug: string;
  onSuccess?: ((data: JoinDuelResponse) => void) | undefined;
};

export function useJoinDuel({ slug, onSuccess }: UseJoinDuelOptions) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations('duel');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => joinDuel(slug),
    onSuccess: (data) => {
      setErrorMessage(null);
      const isNavigating = !onSuccess && data.attemptId !== null;
      void queryClient.invalidateQueries({
        queryKey: duelKeys.detail(slug),
        ...(isNavigating ? { refetchType: 'none' as const } : {}),
      });
      void queryClient.invalidateQueries({
        queryKey: duelKeys.mine(),
        refetchType: 'none',
      });
      void queryClient.invalidateQueries({
        queryKey: attemptKeys.active(),
        ...(isNavigating ? { refetchType: 'none' as const } : {}),
      });
      if (onSuccess) {
        onSuccess(data);
      } else if (data.attemptId) {
        router.push(ROUTES.testAttempt(data.attemptId));
      }
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          setErrorMessage(t('errors.authRequired'));
          return;
        }
        if (error.status === 403) {
          setErrorMessage(t('errors.creatorCannotJoin'));
          return;
        }
        if (error.status === 409) {
          if (error.code === 'DUEL_ALREADY_ACTIVE' || error.code === 'ALREADY_IN_LIVE_DUEL') {
            setErrorMessage(t('errors.alreadyInLiveDuel'));
          } else {
            setErrorMessage(t('errors.cannotJoinNow'));
            void queryClient.invalidateQueries({ queryKey: duelKeys.detail(slug) });
          }
          return;
        }
        if (error.status === 410) {
          setErrorMessage(t('errors.expired'));
          void queryClient.invalidateQueries({ queryKey: duelKeys.detail(slug) });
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
      setErrorMessage(t('errors.joinFailed'));
    },
  });

  const handleJoin = () => {
    setErrorMessage(null);
    mutation.mutate();
  };

  return {
    join: handleJoin,
    isPending: mutation.isPending,
    errorMessage,
  };
}
