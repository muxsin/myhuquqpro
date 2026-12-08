'use client';

import { useTranslations } from 'next-intl';
import { GuestOnly } from '@/entities/session';
import { GoogleAuthButton } from '@/features/auth-by-google';
import { RegisterForm } from '@/features/register';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { resolveSafeNextPath } from '@/shared/lib';
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '@/shared/ui';

export type RegisterViewProps = Readonly<{
  nonce?: string | undefined;
  googleClientId?: string | undefined;
  next?: string | undefined;
}>;

export function RegisterView({ nonce, googleClientId, next }: RegisterViewProps) {
  const t = useTranslations('authViews.register');
  const redirectTo = resolveSafeNextPath(next, ROUTES.profile);
  const loginHref =
    redirectTo !== ROUTES.profile
      ? `${ROUTES.login}?next=${encodeURIComponent(redirectTo)}`
      : ROUTES.login;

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
            <RegisterForm redirectTo={redirectTo} />
          </CardContent>
          <CardFooter className="justify-center border-t border-border pt-4">
            <p className="text-body2-s text-muted-foreground">
              {t('hasAccount')}{' '}
              <Link
                href={loginHref}
                className="font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                {t('signIn')}
              </Link>
            </p>
          </CardFooter>
        </Card>
      </section>
    </GuestOnly>
  );
}
