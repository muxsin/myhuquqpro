'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { attemptKeys } from '@/entities/attempt';
import { certificateKeys } from '@/entities/certificate';
import { courseKeys } from '@/entities/course-progress';
import {
  login,
  LoginInputSchema,
  mapAuthApiError,
  sessionKeys,
  type SessionUser,
} from '@/entities/session';
import { ROUTES } from '@/shared/config';
import { useRouter } from '@/shared/i18n';

export type LoginField = 'email' | 'password';

export type UseLoginOptions = {
  redirectTo?: string | undefined;
  onSuccess?: ((user: SessionUser) => void) | undefined;
};

export function useLogin(options: UseLoginOptions = {}) {
  const { redirectTo = ROUTES.profile, onSuccess } = options;
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations('auth');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<LoginField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: login,
    onSuccess: (user) => {
      queryClient.setQueryData(sessionKeys.me(), user);
      void queryClient.invalidateQueries({ queryKey: courseKeys.all });
      void queryClient.invalidateQueries({ queryKey: certificateKeys.all });
      void queryClient.invalidateQueries({ queryKey: attemptKeys.all });
      if (onSuccess) {
        onSuccess(user);
      } else {
        router.replace(redirectTo);
      }
    },
    onError: (error) => {
      const mapped = mapAuthApiError<LoginField>(error, t, ['email', 'password'], {
        context: 'login',
      });
      setFieldErrors(mapped.fieldErrors);
      setFormError(mapped.formError);
    },
  });

  const handleEmailChange = (value: string) => {
    setEmail(value);
    if (fieldErrors.email || formError) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.email;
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

    const parsed = LoginInputSchema.safeParse({ email, password });
    if (!parsed.success) {
      const nextErrors: Partial<Record<LoginField, string>> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path[0];
        if (path === 'email' && !nextErrors.email) {
          nextErrors.email = t('validation.emailInvalid');
        }
        if (path === 'password' && !nextErrors.password) {
          nextErrors.password = t('validation.passwordRequired');
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    mutation.mutate(parsed.data);
  };

  return {
    email,
    password,
    fieldErrors,
    formError,
    isPending: mutation.isPending,
    setEmail: handleEmailChange,
    setPassword: handlePasswordChange,
    handleSubmit,
  };
}
