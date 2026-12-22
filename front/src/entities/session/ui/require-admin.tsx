'use client';

import { useTranslations } from 'next-intl';
import { useEffect, type ReactNode } from 'react';
import { ROUTES } from '@/shared/config';
import { Link, useRouter } from '@/shared/i18n';
import { Button, EmptyState, ErrorState } from '@/shared/ui';
import { clearLogout, isLoggingOutOnCurrentPath } from '../model/logout-state';
import { useSession } from '../model/use-session';
import { AuthGuardSkeleton } from './auth-guard-skeleton';

export type RequireAdminProps = Readonly<{
  children: ReactNode;
  redirectTo?: string | undefined;
  forbiddenRedirectTo?: string | undefined;
  fallback?: ReactNode | undefined;
}>;

export function RequireAdmin({
  children,
  redirectTo = ROUTES.login,
  forbiddenRedirectTo,
  fallback,
}: RequireAdminProps) {
  const router = useRouter();
  const { user, isLoading, isError, refetch } = useSession();
  const tCommon = useTranslations('common');
  const tAuth = useTranslations('auth');

  useEffect(() => {
    return () => {
      clearLogout();
    };
  }, []);

  useEffect(() => {
    if (isLoading || isError) {
      return;
    }
    if (!user) {
      if (!isLoggingOutOnCurrentPath()) {
        router.replace(redirectTo);
      }
      return;
    }
    if (user.role !== 'admin' && forbiddenRedirectTo) {
      router.replace(forbiddenRedirectTo);
    }
  }, [forbiddenRedirectTo, isError, isLoading, redirectTo, router, user]);

  if (isLoading) {
    return <>{fallback ?? <AuthGuardSkeleton />}</>;
  }

  if (isError) {
    return (
      <div className="mx-auto w-full max-w-content py-8">
        <ErrorState
          titleAs="h1"
          title={tAuth('sessionLoadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  if (user && user.role !== 'admin' && !forbiddenRedirectTo) {
    return (
      <div className="mx-auto w-full max-w-content py-8">
        <EmptyState
          titleAs="h1"
          title={tAuth('forbiddenTitle')}
          description={tAuth('forbiddenDescription')}
          action={
            <Button asChild>
              <Link href={ROUTES.home}>{tAuth('forbiddenAction')}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (!user || user.role !== 'admin') {
    return <>{fallback ?? <AuthGuardSkeleton />}</>;
  }

  return <>{children}</>;
}
