'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { adminUserKeys, type AdminUser } from '@/entities/admin-user';
import { getApiErrorKind } from '@/shared/api';
import { toast } from '@/shared/ui';
import {
  grantAdminPro,
  GrantProInputSchema,
  type GrantProInput,
  type ProAction,
} from '../api/grant-pro-api';

const DEFAULT_DAYS = '30';

export function useGrantPro(user: AdminUser, onDone: () => void) {
  const t = useTranslations('admin.users.pro');
  const queryClient = useQueryClient();
  const [action, setAction] = useState<ProAction>('grant');
  const [days, setDays] = useState(DEFAULT_DAYS);
  const [error, setError] = useState<string | undefined>(undefined);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);

  const reset = () => {
    setAction('grant');
    setDays(DEFAULT_DAYS);
    setError(undefined);
    setFieldError(undefined);
  };

  const mutation = useMutation({
    mutationFn: (input: GrantProInput) => grantAdminPro(user.id, input),
    onSuccess: async (_data, input) => {
      toast.success(input.action === 'grant' ? t('granted') : t('revoked'));
      await queryClient.invalidateQueries({ queryKey: adminUserKeys.all });
      reset();
      onDone();
    },
    onError: (err) => {
      const kind = getApiErrorKind(err);
      if (kind === 'conflict') setError(t('errors.conflict'));
      else if (kind === 'forbidden') setError(t('errors.forbidden'));
      else if (kind === 'validation') setFieldError(t('errors.days'));
      else if (kind === 'network') setError(t('errors.network'));
      else setError(t('errors.generic'));
    },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) return;
    setError(undefined);
    setFieldError(undefined);
    const parsed = GrantProInputSchema.safeParse({ action, days: Number(days) });
    if (!parsed.success || days.trim() === '') {
      setFieldError(t('errors.days'));
      return;
    }
    mutation.mutate(parsed.data);
  };

  return {
    action,
    days,
    error,
    fieldError,
    isPending: mutation.isPending,
    setAction: (value: ProAction) => {
      setAction(value);
      setError(undefined);
    },
    setDays: (value: string) => {
      setDays(value);
      setFieldError(undefined);
    },
    submit,
    reset,
  };
}
