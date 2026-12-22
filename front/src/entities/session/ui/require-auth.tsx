'use client';

import { useTranslations } from 'next-intl';
import { useEffect, type ReactNode } from 'react';
import { ROUTES } from '@/shared/config';
import { useRouter } from '@/shared/i18n';
import { ErrorState } from '@/shared/ui';
import { clearLogout, isLoggingOutOnCurrentPath } from '../model/logout-state';
import { useSession } from '../model/use-session';
import { AuthGuardSkeleton } from './auth-guard-skeleton';

export type RequireAuthProps = Readonly<{
  children: ReactNode;
  redirectTo?: string | undefined;
  fallback?: ReactNode | undefined;
}>;

export function RequireAuth({ children, redirectTo = ROUTES.login, fallback }: RequireAuthProps) {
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
    if (!isLoading && !isError && !user && !isLoggingOutOnCurrentPath()) {
      router.replace(redirectTo);
    }
  }, [isError, isLoading, redirectTo, router, user]);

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

  if (!user) {
    return <>{fallback ?? <AuthGuardSkeleton />}</>;
  }

  return <>{children}</>;
}
