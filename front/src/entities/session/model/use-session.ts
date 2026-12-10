'use client';

import { useQuery } from '@tanstack/react-query';
import { ApiError } from '@/shared/api';
import { useAuthCookieHint } from './auth-cookie-hint';
import type { SessionUser } from './schemas';

export const sessionKeys = {
  all: ['session'] as const,
  me: () => [...sessionKeys.all, 'me'] as const,
};

export function useSession() {
  const hasAuthCookie = useAuthCookieHint();

  const query = useQuery<SessionUser | null>({
    queryKey: sessionKeys.me(),
    queryFn: async ({ signal }) => {
      try {
        const { getMe } = await import('../api/session-api');
        return await getMe({ signal });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          return null;
        }
        throw error;
      }
    },
    ...(hasAuthCookie === false
      ? {
          initialData: null,
          staleTime: (q) =>
            q.state.data === null || q.state.data === undefined ? Infinity : 60_000,
        }
      : {}),
    retry: false,
  });

  return {
    ...query,
    user: query.data ?? null,
  };
}
