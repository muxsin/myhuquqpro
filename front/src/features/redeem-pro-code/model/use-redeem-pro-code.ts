'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { sessionKeys } from '@/entities/session';
import { ApiError } from '@/shared/api';
import { redeemProCode, RedeemProInputSchema, type RedeemProResponse } from '../api/redeem-pro-api';

export type UseRedeemProCodeOptions = {
  onRedeemed?: ((result: RedeemProResponse) => void) | undefined;
};

export function useRedeemProCode(options: UseRedeemProCodeOptions = {}) {
  const { onRedeemed } = options;
  const queryClient = useQueryClient();
  const t = useTranslations('pro');

  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: redeemProCode,
    onSuccess: async (data) => {
      setCode('');
      setFieldError(undefined);
      setFormError(null);
      await queryClient.invalidateQueries({ queryKey: sessionKeys.me() });
      toast.success(t('redeemSuccess', { days: data.days }));
      onRedeemed?.(data);
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) {
        setFormError(t('errors.generic'));
        return;
      }

      if (error.status === 0 || error.code === 'NETWORK_ERROR') {
        setFormError(t('errors.network'));
        return;
      }

      if (error.status === 401 || error.code === 'UNAUTHORIZED') {
        setFormError(t('errors.authRequired'));
        return;
      }

      if (error.status === 429 || error.code === 'RATE_LIMITED') {
        setFormError(t('errors.rateLimited'));
        return;
      }

      if (error.status === 409 || error.code === 'PRO_CODE_ALREADY_USED') {
        setFieldError(t('errors.codeAlreadyUsed'));
        return;
      }

      if (
        error.status === 422 ||
        error.code === 'PRO_CODE_INVALID' ||
        error.code === 'VALIDATION_ERROR'
      ) {
        setFieldError(t('errors.codeInvalid'));
        return;
      }

      setFormError(t('errors.generic'));
    },
  });

  const handleCodeChange = (nextValue: string) => {
    setCode(nextValue);
    if (fieldError || formError) {
      setFieldError(undefined);
      setFormError(null);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFieldError(undefined);
    setFormError(null);

    const parsed = RedeemProInputSchema.safeParse({ code });
    if (!parsed.success) {
      setFieldError(t('errors.codeRequired'));
      return;
    }

    mutation.mutate(parsed.data);
  };

  return {
    code,
    fieldError,
    formError,
    isPending: mutation.isPending,
    setCode: handleCodeChange,
    handleSubmit,
  };
}
