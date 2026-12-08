'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { attemptKeys } from '@/entities/attempt';
import { certificateKeys } from '@/entities/certificate';
import { courseKeys } from '@/entities/course-progress';
import { googleLogin, mapAuthApiError, sessionKeys, type SessionUser } from '@/entities/session';
import { ROUTES } from '@/shared/config';
import { useRouter, type AppLocale } from '@/shared/i18n';

type GoogleCredentialResponse = {
  credential?: string;
};

type GoogleButtonConfig = {
  type?: 'standard' | 'icon';
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  locale?: string;
  width?: number;
};

type GoogleAccountsId = {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
  }) => void;
  renderButton: (parent: HTMLElement, options: GoogleButtonConfig) => void;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- augmenting global Window requires interface
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

export type UseGoogleAuthOptions = {
  clientId?: string | undefined;
  redirectTo?: string | undefined;
  onSuccess?: ((user: SessionUser) => void) | undefined;
};

export function useGoogleAuth(options: UseGoogleAuthOptions = {}) {
  const {
    clientId = process.env['NEXT_PUBLIC_GOOGLE_CLIENT_ID'],
    redirectTo = ROUTES.profile,
    onSuccess,
  } = options;
  const router = useRouter();
  const locale = useLocale() as AppLocale;
  const queryClient = useQueryClient();
  const t = useTranslations('auth');

  const buttonContainerRef = useRef<HTMLDivElement | null>(null);
  const [scriptLoaded, setScriptLoaded] = useState(
    () => typeof window !== 'undefined' && Boolean(window.google?.accounts?.id),
  );
  const [scriptFailed, setScriptFailed] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: googleLogin,
    onSuccess: (user) => {
      queryClient.setQueryData(sessionKeys.me(), user);
      void queryClient.invalidateQueries({ queryKey: courseKeys.all });
      void queryClient.invalidateQueries({ queryKey: certificateKeys.all });
      void queryClient.invalidateQueries({ queryKey: attemptKeys.all });
      if (onSuccess) {
        onSuccess(user);
      } else {
        router.replace(redirectTo);
      }
    },
    onError: (error) => {
      const mapped = mapAuthApiError<never>(error, t, [], { context: 'google' });
      setErrorMessage(mapped.formError);
    },
  });

  const submitCredentialRef = useRef((credential: string) => {
    setErrorMessage(null);
    mutation.mutate({ credential });
  });

  useEffect(() => {
    submitCredentialRef.current = (credential: string) => {
      setErrorMessage(null);
      mutation.mutate({ credential });
    };
  }, [mutation]);

  useEffect(() => {
    if (!clientId) {
      return;
    }

    const googleId = window.google?.accounts?.id;
    const container = buttonContainerRef.current;
    if (!googleId || !container) {
      return;
    }

    googleId.initialize({
      client_id: clientId,
      callback: (response) => {
        if (response.credential) {
          submitCredentialRef.current(response.credential);
        } else {
          setErrorMessage(t('errors.googleFailed'));
        }
      },
    });

    container.innerHTML = '';
    const containerWidth = container.offsetWidth;
    googleId.renderButton(container, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      locale,
      ...(containerWidth > 0 ? { width: containerWidth } : {}),
    });
  }, [clientId, locale, scriptLoaded, t]);

  const handleScriptLoad = useCallback(() => {
    setScriptFailed(false);
    setScriptLoaded(true);
  }, []);

  const handleScriptError = useCallback(() => {
    setScriptFailed(true);
    setErrorMessage(t('errors.googleUnavailable'));
  }, [t]);

  return {
    clientId,
    buttonContainerRef,
    isReady: scriptLoaded && !scriptFailed,
    isScriptFailed: scriptFailed,
    isPending: mutation.isPending,
    errorMessage,
    handleScriptLoad,
    handleScriptError,
  };
}
