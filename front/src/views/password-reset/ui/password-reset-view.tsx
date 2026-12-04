'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { GuestOnly } from '@/entities/session';
import { ForgotPasswordForm, ResetPasswordForm } from '@/features/password-reset';
import { Card, CardContent, CardDescription, CardHeader } from '@/shared/ui';

export type PasswordResetViewProps = Readonly<{
  token?: string | undefined;
}>;

export function PasswordResetView({ token }: PasswordResetViewProps) {
  const t = useTranslations('authViews.passwordReset');
  const propToken = token?.trim() ?? '';
  const [capturedToken, setCapturedToken] = useState(propToken);

  if (propToken && propToken !== capturedToken) {
    setCapturedToken(propToken);
  }

  const hasToken = capturedToken.length > 0;

  useEffect(() => {
    if (!hasToken || typeof window === 'undefined') {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.has('token')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, [hasToken]);

  if (hasToken) {
    return (
      <section className="mx-auto w-full max-w-md py-4 md:py-8">
        <Card>
          <CardHeader>
            <h1 className="text-h2 text-foreground">{t('resetTitle')}</h1>
            <CardDescription>{t('resetSubtitle')}</CardDescription>
          </CardHeader>
          <CardContent>
            <ResetPasswordForm token={capturedToken} />
          </CardContent>
        </Card>
      </section>
    );
  }

  return (
    <GuestOnly>
      <section className="mx-auto w-full max-w-md py-4 md:py-8">
        <Card>
          <CardHeader>
            <h1 className="text-h2 text-foreground">{t('forgotTitle')}</h1>
            <CardDescription>{t('forgotSubtitle')}</CardDescription>
          </CardHeader>
          <CardContent>
            <ForgotPasswordForm />
          </CardContent>
        </Card>
      </section>
    </GuestOnly>
  );
}
