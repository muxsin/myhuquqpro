'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import {
  mapAuthApiError,
  resetPassword,
  ResetPasswordInputSchema,
  sessionKeys,
} from '@/entities/session';
import { ROUTES } from '@/shared/config';
import { useRouter } from '@/shared/i18n';

export type ResetPasswordField = 'token' | 'password';

export type UseResetPasswordOptions = {
  initialToken?: string | undefined;
  redirectTo?: string | undefined;
  onSuccess?: (() => void) | undefined;
};

export function useResetPassword(options: UseResetPasswordOptions = {}) {
  const { initialToken = '', redirectTo = ROUTES.login, onSuccess } = options;
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations('auth');

  const [token, setToken] = useState(initialToken);
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<ResetPasswordField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: resetPassword,
    onSuccess: () => {
      queryClient.clear();
      queryClient.setQueryData(sessionKeys.me(), null);
      toast.success(t('resetSuccess'));
      if (onSuccess) {
        onSuccess();
      } else {
        router.replace(redirectTo);
      }
    },
    onError: (error) => {
      const mapped = mapAuthApiError<ResetPasswordField>(error, t, ['token', 'password'], {
        context: 'reset',
      });
      setFieldErrors(mapped.fieldErrors);
      setFormError(mapped.formError);
    },
  });

  const handleTokenChange = (value: string) => {
    setToken(value);
    if (fieldErrors.token || formError) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.token;
        return next;
      });
      setFormError(null);
    }
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    if (fieldErrors.password || formError) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.password;
        return next;
      });
      setFormError(null);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const parsed = ResetPasswordInputSchema.safeParse({ token, password });
    if (!parsed.success) {
      const nextErrors: Partial<Record<ResetPasswordField, string>> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path[0];
        if (path === 'token' && !nextErrors.token) {
          nextErrors.token = t('validation.tokenRequired');
        }
        if (path === 'password' && !nextErrors.password) {
          nextErrors.password = t('validation.passwordMin');
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    mutation.mutate(parsed.data);
  };

  return {
    token,
    password,
    fieldErrors,
    formError,
    isPending: mutation.isPending,
    setToken: handleTokenChange,
    setPassword: handlePasswordChange,
    handleSubmit,
  };
}
