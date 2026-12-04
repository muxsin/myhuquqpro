'use client';

import { useTranslations } from 'next-intl';
import { GuestOnly } from '@/entities/session';
import { ForgotPasswordForm, ResetPasswordForm } from '@/features/password-reset';
import { Card, CardContent, CardDescription, CardHeader } from '@/shared/ui';

export type PasswordResetViewProps = Readonly<{
  token?: string | undefined;
}>;

export function PasswordResetView({ token }: PasswordResetViewProps) {
  const t = useTranslations('authViews.passwordReset');
  const trimmedToken = token?.trim() ?? '';
  const hasToken = trimmedToken.length > 0;

  return (
    <GuestOnly>
      <section className="mx-auto w-full max-w-md py-4 md:py-8">
        <Card>
          <CardHeader>
            <h1 className="text-h2 text-foreground">
              {hasToken ? t('resetTitle') : t('forgotTitle')}
            </h1>
            <CardDescription>{hasToken ? t('resetSubtitle') : t('forgotSubtitle')}</CardDescription>
          </CardHeader>
          <CardContent>
            {hasToken ? <ResetPasswordForm token={trimmedToken} /> : <ForgotPasswordForm />}
          </CardContent>
        </Card>
      </section>
    </GuestOnly>
  );
}
