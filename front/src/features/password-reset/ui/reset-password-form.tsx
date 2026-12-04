'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib';
import { Button, FormError, PasswordField, TextField } from '@/shared/ui';
import { useResetPassword } from '../model/use-reset-password';

export type ResetPasswordFormProps = Readonly<{
  token?: string | undefined;
  redirectTo?: string | undefined;
  onSuccess?: (() => void) | undefined;
  className?: string | undefined;
}>;

export function ResetPasswordForm({
  token: initialToken,
  redirectTo,
  onSuccess,
  className,
}: ResetPasswordFormProps) {
  const t = useTranslations('auth');
  const {
    token,
    password,
    fieldErrors,
    formError,
    isPending,
    setToken,
    setPassword,
    handleSubmit,
  } = useResetPassword({ initialToken, redirectTo, onSuccess });

  const hasInitialToken = Boolean(initialToken?.trim());

  return (
    <form onSubmit={handleSubmit} noValidate className={cn('space-y-4', className)}>
      {!hasInitialToken ? (
        <TextField
          name="token"
          type="text"
          autoComplete="one-time-code"
          label={t('tokenLabel')}
          value={token}
          onChange={(event) => setToken(event.target.value)}
          error={fieldErrors.token}
          disabled={isPending}
        />
      ) : null}
      <PasswordField
        name="password"
        autoComplete="new-password"
        label={t('newPasswordLabel')}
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
        {t('resetPassword')}
      </Button>
    </form>
  );
}
