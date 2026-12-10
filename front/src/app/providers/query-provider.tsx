'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import { useEffect, useState, type ReactNode } from 'react';
import { AuthCookieHintProvider, sessionKeys } from '@/entities/session';
import { subscribeToastRequest } from '@/shared/lib';

const MountedToaster = dynamic(
  () => import('./mounted-toaster').then((mod) => mod.MountedToaster),
  { ssr: false },
);

type QueryProviderProps = Readonly<{
  hasAuthCookie?: boolean | undefined;
  children: ReactNode;
}>;

export function QueryProvider({ hasAuthCookie, children }: QueryProviderProps) {
  const [showToaster, setShowToaster] = useState(() => hasAuthCookie !== false);
  const [queryClient] = useState(() => {
    const client = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 60_000,
          retry: 1,
          refetchOnWindowFocus: false,
        },
      },
    });
    if (hasAuthCookie === false) {
      client.setQueryData(sessionKeys.me(), null, { updatedAt: Date.now() });
    }
    return client;
  });

  useEffect(() => {
    if (hasAuthCookie !== false) {
      return;
    }
    const reveal = () => setShowToaster(true);
    const unsubscribe = subscribeToastRequest(reveal);
    window.addEventListener('pointerdown', reveal, { once: true, passive: true });
    window.addEventListener('keydown', reveal, { once: true, passive: true });
    window.addEventListener('submit', reveal, { once: true, passive: true });
    return () => {
      unsubscribe();
      window.removeEventListener('pointerdown', reveal);
      window.removeEventListener('keydown', reveal);
      window.removeEventListener('submit', reveal);
    };
  }, [hasAuthCookie]);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthCookieHintProvider hasAuthCookie={hasAuthCookie}>
        {children}
        {showToaster ? <MountedToaster /> : null}
      </AuthCookieHintProvider>
    </QueryClientProvider>
  );
}
