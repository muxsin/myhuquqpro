'use client';

import { useQuery } from '@tanstack/react-query';
import { ApiError } from '@/shared/api';
import { getMe } from '../api/session-api';
import type { SessionUser } from './schemas';

export const sessionKeys = {
  all: ['session'] as const,
  me: () => [...sessionKeys.all, 'me'] as const,
};

export function useSession() {
  const query = useQuery<SessionUser | null>({
    queryKey: sessionKeys.me(),
    queryFn: async ({ signal }) => {
      try {
        return await getMe({ signal });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          return null;
        }
        throw error;
      }
    },
    retry: false,
  });

  return {
    ...query,
    user: query.data ?? null,
  };
}
