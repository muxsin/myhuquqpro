'use client';

import type { ReactNode } from 'react';
import { ROUTES } from '@/shared/config';
import { usePathname } from '@/shared/i18n';

export function HideOnAdmin({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();

  if (pathname === ROUTES.admin || pathname.startsWith(`${ROUTES.admin}/`)) {
    return null;
  }

  return <>{children}</>;
}
