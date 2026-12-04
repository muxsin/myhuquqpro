'use client';

import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { forgotPassword, ForgotPasswordInputSchema, mapAuthApiError } from '@/entities/session';

export type ForgotPasswordField = 'email';

export function useForgotPassword() {
  const t = useTranslations('auth');

  const [email, setEmail] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<ForgotPasswordField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSent, setIsSent] = useState(false);

  const mutation = useMutation({
    mutationFn: forgotPassword,
    onSuccess: () => {
      setIsSent(true);
    },
    onError: (error) => {
      const mapped = mapAuthApiError<ForgotPasswordField>(error, t, ['email'], {
        context: 'forgot',
      });
      setFieldErrors(mapped.fieldErrors);
      setFormError(mapped.formError);
    },
  });

  const handleEmailChange = (value: string) => {
    setEmail(value);
    if (fieldErrors.email || formError || isSent) {
      setFieldErrors({});
      setFormError(null);
      setIsSent(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const parsed = ForgotPasswordInputSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldErrors({ email: t('validation.emailInvalid') });
      return;
    }

    setFieldErrors({});
    mutation.mutate(parsed.data);
  };

  return {
    email,
    fieldErrors,
    formError,
    isSent,
    isPending: mutation.isPending,
    setEmail: handleEmailChange,
    handleSubmit,
  };
}
