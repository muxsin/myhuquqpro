'use client';

import { useTranslations } from 'next-intl';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import { Button, FormError, TextField } from '@/shared/ui';
import { useForgotPassword } from '../model/use-forgot-password';

export type ForgotPasswordFormProps = Readonly<{
  className?: string | undefined;
}>;

export function ForgotPasswordForm({ className }: ForgotPasswordFormProps) {
  const t = useTranslations('auth');
  const { email, fieldErrors, formError, isSent, isPending, setEmail, handleSubmit } =
    useForgotPassword();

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
      {isSent ? (
        <div
          role="status"
          className="rounded-control border border-success/25 bg-success-soft px-3.5 py-2.5 text-body2-s text-success-soft-foreground"
        >
          {t('resetRequestSent')}
        </div>
      ) : null}
      <FormError message={formError} />
      <Button type="submit" size="lg" loading={isPending} className="w-full">
        {t('sendResetLink')}
      </Button>
      <div className="text-center">
        <Link
          href={ROUTES.login}
          className="text-body2-s text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          {t('backToSignIn')}
        </Link>
      </div>
    </form>
  );
}
