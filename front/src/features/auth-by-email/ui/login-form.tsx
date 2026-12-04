'use client';

import { useTranslations } from 'next-intl';
import type { SessionUser } from '@/entities/session';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import { Button, FormError, PasswordField, TextField } from '@/shared/ui';
import { useLogin } from '../model/use-login';

export type LoginFormProps = Readonly<{
  redirectTo?: string | undefined;
  onSuccess?: ((user: SessionUser) => void) | undefined;
  className?: string | undefined;
}>;

export function LoginForm({ redirectTo, onSuccess, className }: LoginFormProps) {
  const t = useTranslations('auth');
  const {
    email,
    password,
    fieldErrors,
    formError,
    isPending,
    setEmail,
    setPassword,
    handleSubmit,
  } = useLogin({ redirectTo, onSuccess });

  return (
    <form onSubmit={handleSubmit} noValidate className={cn('space-y-4', className)}>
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
        autoComplete="current-password"
        label={t('passwordLabel')}
        showPasswordLabel={t('showPassword')}
        hidePasswordLabel={t('hidePassword')}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={fieldErrors.password}
        disabled={isPending}
      />
      <div className="flex justify-end">
        <Link
          href={ROUTES.passwordReset}
          className="text-body2-s text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          {t('forgotPassword')}
        </Link>
      </div>
      <FormError message={formError} />
      <Button type="submit" size="lg" loading={isPending} className="w-full">
        {t('signIn')}
      </Button>
    </form>
  );
}
