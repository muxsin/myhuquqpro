'use client';

import { useTranslations } from 'next-intl';
import { GuestOnly } from '@/entities/session';
import { LoginForm } from '@/features/auth-by-email';
import { GoogleAuthButton } from '@/features/auth-by-google';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { resolveSafeNextPath } from '@/shared/lib';
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '@/shared/ui';

export type LoginViewProps = Readonly<{
  nonce?: string | undefined;
  googleClientId?: string | undefined;
  next?: string | undefined;
}>;

export function LoginView({ nonce, googleClientId, next }: LoginViewProps) {
  const t = useTranslations('authViews.login');
  const redirectTo = resolveSafeNextPath(next, ROUTES.profile);
  const registerHref =
    redirectTo !== ROUTES.profile
      ? `${ROUTES.register}?next=${encodeURIComponent(redirectTo)}`
      : ROUTES.register;

  return (
    <GuestOnly redirectTo={redirectTo}>
      <section className="mx-auto w-full max-w-md py-4 md:py-8">
        <Card>
          <CardHeader>
            <h1 className="text-h2 text-foreground">{t('title')}</h1>
            <CardDescription>{t('subtitle')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <GoogleAuthButton nonce={nonce} clientId={googleClientId} redirectTo={redirectTo} />
            <LoginForm redirectTo={redirectTo} />
          </CardContent>
          <CardFooter className="justify-center border-t border-border pt-4">
            <p className="text-body2-s text-muted-foreground">
              {t('noAccount')}{' '}
              <Link
                href={registerHref}
                className="font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                {t('createAccount')}
              </Link>
            </p>
          </CardFooter>
        </Card>
      </section>
    </GuestOnly>
  );
}
