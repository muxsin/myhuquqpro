'use client';

import { useEffect, type ReactNode } from 'react';
import { ROUTES } from '@/shared/config';
import { useRouter } from '@/shared/i18n';
import { useSession } from '../model/use-session';
import { AuthGuardSkeleton } from './auth-guard-skeleton';

export type GuestOnlyProps = Readonly<{
  children: ReactNode;
  redirectTo?: string | undefined;
  fallback?: ReactNode | undefined;
}>;

export function GuestOnly({ children, redirectTo = ROUTES.profile, fallback }: GuestOnlyProps) {
  const router = useRouter();
  const { user, isLoading } = useSession();

  useEffect(() => {
    if (!isLoading && user) {
      router.replace(redirectTo);
    }
  }, [isLoading, redirectTo, router, user]);

  if (isLoading) {
    return <>{fallback ?? <AuthGuardSkeleton />}</>;
  }

  if (user) {
    return <>{fallback ?? <AuthGuardSkeleton />}</>;
  }

  return <>{children}</>;
}
