'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { beginLogout, logout, mapAuthApiError, sessionKeys } from '@/entities/session';
import { ApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { useRouter } from '@/shared/i18n';

export type UseLogoutOptions = {
  redirectTo?: string | undefined;
  onSuccess?: (() => void) | undefined;
};

export function useLogout(options: UseLogoutOptions = {}) {
  const { redirectTo = ROUTES.home, onSuccess } = options;
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations('auth');

  const mutation = useMutation({
    mutationFn: async () => {
      try {
        await logout();
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          return;
        }
        throw error;
      }
    },
    onSuccess: () => {
      beginLogout();
      queryClient.clear();
      queryClient.setQueryData(sessionKeys.me(), null);
      onSuccess?.();
      router.replace(redirectTo);
    },
    onError: (error) => {
      const mapped = mapAuthApiError<never>(error, t, []);
      if (mapped.formError) {
        toast.error(mapped.formError);
      }
    },
  });

  return {
    signOut: () => mutation.mutate(),
    isPending: mutation.isPending,
  };
}
