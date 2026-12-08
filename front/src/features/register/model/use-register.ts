'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { attemptKeys } from '@/entities/attempt';
import { certificateKeys } from '@/entities/certificate';
import { courseKeys } from '@/entities/course-progress';
import {
  mapAuthApiError,
  register,
  RegisterInputSchema,
  sessionKeys,
  type SessionUser,
} from '@/entities/session';
import { ROUTES } from '@/shared/config';
import { useRouter, type AppLocale } from '@/shared/i18n';

export type RegisterField = 'name' | 'email' | 'password';

export type UseRegisterOptions = {
  redirectTo?: string | undefined;
  onSuccess?: ((user: SessionUser) => void) | undefined;
};

export function useRegister(options: UseRegisterOptions = {}) {
  const { redirectTo = ROUTES.profile, onSuccess } = options;
  const router = useRouter();
  const locale = useLocale() as AppLocale;
  const queryClient = useQueryClient();
  const t = useTranslations('auth');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<RegisterField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: register,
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
      const mapped = mapAuthApiError<RegisterField>(error, t, ['name', 'email', 'password'], {
        context: 'register',
      });
      setFieldErrors(mapped.fieldErrors);
      setFormError(mapped.formError);
    },
  });

  const handleNameChange = (value: string) => {
    setName(value);
    if (fieldErrors.name || formError) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.name;
        return next;
      });
      setFormError(null);
    }
  };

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

    const parsed = RegisterInputSchema.safeParse({ name, email, password, locale });
    if (!parsed.success) {
      const nextErrors: Partial<Record<RegisterField, string>> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path[0];
        if (path === 'name' && !nextErrors.name) {
          nextErrors.name = t('validation.nameLength');
        }
        if (path === 'email' && !nextErrors.email) {
          nextErrors.email = t('validation.emailInvalid');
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
    name,
    email,
    password,
    fieldErrors,
    formError,
    isPending: mutation.isPending,
    setName: handleNameChange,
    setEmail: handleEmailChange,
    setPassword: handlePasswordChange,
    handleSubmit,
  };
}
