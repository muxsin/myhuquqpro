'use client';

import { useTranslations } from 'next-intl';
import type { SessionUser } from '@/entities/session';
import { cn } from '@/shared/lib';
import { Button, FormError, PasswordField, TextField } from '@/shared/ui';
import { useRegister } from '../model/use-register';

export type RegisterFormProps = Readonly<{
  redirectTo?: string | undefined;
  onSuccess?: ((user: SessionUser) => void) | undefined;
  className?: string | undefined;
}>;

export function RegisterForm({ redirectTo, onSuccess, className }: RegisterFormProps) {
  const t = useTranslations('auth');
  const {
    name,
    email,
    password,
    fieldErrors,
    formError,
    isPending,
    setName,
    setEmail,
    setPassword,
    handleSubmit,
  } = useRegister({ redirectTo, onSuccess });

  return (
    <form onSubmit={handleSubmit} noValidate className={cn('space-y-4', className)}>
      <TextField
        name="name"
        type="text"
        autoComplete="name"
        label={t('nameLabel')}
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={fieldErrors.name}
        disabled={isPending}
      />
      <TextField
        name="email"
        type="email"
        autoComplete="email"
        label={t('emailLabel')}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={fieldErrors.email}
        disabled={isPending}
      />
      <PasswordField
        name="password"
        autoComplete="new-password"
        label={t('passwordLabel')}
        helperText={t('passwordHint')}
        showPasswordLabel={t('showPassword')}
        hidePasswordLabel={t('hidePassword')}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={fieldErrors.password}
        disabled={isPending}
      />
      <FormError message={formError} />
      <Button type="submit" size="lg" loading={isPending} className="w-full">
        {t('register')}
      </Button>
    </form>
  );
}
