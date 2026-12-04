'use client';

import { useTranslations } from 'next-intl';
import Script from 'next/script';
import type { SessionUser } from '@/entities/session';
import { cn } from '@/shared/lib';
import { FormError, Skeleton } from '@/shared/ui';
import { useGoogleAuth } from '../model/use-google-auth';

const GOOGLE_GSI_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

export type GoogleAuthButtonProps = Readonly<{
  clientId?: string | undefined;
  redirectTo?: string | undefined;
  nonce?: string | undefined;
  onSuccess?: ((user: SessionUser) => void) | undefined;
  className?: string | undefined;
}>;

export function GoogleAuthButton({
  clientId,
  redirectTo,
  nonce,
  onSuccess,
  className,
}: GoogleAuthButtonProps) {
  const t = useTranslations('auth');
  const {
    clientId: resolvedClientId,
    buttonContainerRef,
    isReady,
    isScriptFailed,
    isPending,
    errorMessage,
    handleScriptLoad,
    handleScriptError,
  } = useGoogleAuth({ clientId, redirectTo, onSuccess });

  if (!resolvedClientId) {
    return null;
  }

  return (
    <div className={cn('space-y-3', className)}>
      <Script
        src={GOOGLE_GSI_SCRIPT_URL}
        strategy="afterInteractive"
        onLoad={handleScriptLoad}
        onError={handleScriptError}
        {...(nonce ? { nonce } : {})}
      />
      {!isReady && !isScriptFailed ? <Skeleton className="h-10 w-full rounded-control" /> : null}
      <div
        ref={buttonContainerRef}
        aria-label={t('googleSignInLabel')}
        aria-busy={isPending || undefined}
        className={cn(
          'min-h-10 w-full',
          !isReady && 'hidden',
          isPending && 'pointer-events-none opacity-60',
        )}
      />
      <FormError message={errorMessage} />
    </div>
  );
}
