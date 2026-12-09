'use client';

import type { ReactNode } from 'react';
import { ROUTES } from '@/shared/config';
import { usePathname } from '@/shared/i18n';

export type LocaleShellProps = Readonly<{
  header: ReactNode;
  footer: ReactNode;
  helpButton: ReactNode;
  children: ReactNode;
}>;

export function LocaleShell({ header, footer, helpButton, children }: LocaleShellProps) {
  const pathname = usePathname();

  if (pathname === ROUTES.dev || pathname.startsWith(`${ROUTES.dev}/`)) {
    return <>{children}</>;
  }

  if (pathname === ROUTES.admin || pathname.startsWith(`${ROUTES.admin}/`)) {
    return (
      <div className="flex min-h-screen flex-col">
        <main className="mx-auto w-full max-w-content flex-1 px-4 py-6 md:px-6 md:py-8 lg:px-8">
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      {header}
      <main className="mx-auto w-full max-w-content flex-1 px-4 py-6 md:px-6 md:py-8 lg:px-8">
        {children}
      </main>
      {footer}
      {helpButton}
    </div>
  );
}
