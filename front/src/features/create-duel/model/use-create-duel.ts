'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { attemptKeys } from '@/entities/attempt';
import { createDuel, duelKeys, type CreateDuelResponse } from '@/entities/duel';
import { ApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { useRouter } from '@/shared/i18n';

export type UseCreateDuelOptions = {
  onSuccess?: ((data: CreateDuelResponse) => void) | undefined;
};

export function useCreateDuel(options: UseCreateDuelOptions = {}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations('duel');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => createDuel({ mode: 'link' }),
    onSuccess: (data) => {
      setErrorMessage(null);
      void queryClient.invalidateQueries({ queryKey: duelKeys.all });
      void queryClient.invalidateQueries({ queryKey: attemptKeys.active() });
      if (options.onSuccess) {
        options.onSuccess(data);
      } else {
        router.push(ROUTES.testAttempt(data.attemptId));
      }
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          setErrorMessage(t('errors.authRequired'));
          return;
        }
        if (error.status === 429) {
          setErrorMessage(t('errors.rateLimited'));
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
    mutation.mutate();
  };

  return {
    create: handleCreate,
    isPending: mutation.isPending,
    errorMessage,
  };
}
