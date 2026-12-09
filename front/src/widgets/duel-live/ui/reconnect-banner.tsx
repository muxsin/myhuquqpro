'use client';

import { RefreshCw, WifiOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { DUEL_LIVE_RECONNECT_WINDOW_SECONDS, ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import { Button } from '@/shared/ui';
import { useCountdown } from '../model/use-countdown';
import type { LiveConnectionState, LiveDuelSeatState } from '../model/use-live-duel';

export type ReconnectBannerProps = Readonly<{
  slug: string;
  connectionState: LiveConnectionState;
  opponent: LiveSeatStateBanner | null;
  clockOffsetMs: number;
  onRetry?: (() => void) | undefined;
  className?: string | undefined;
}>;

type LiveSeatStateBanner = Pick<LiveDuelSeatState, 'seat' | 'name' | 'connected' | 'reconnectBy'>;

export function ReconnectBanner({
  slug,
  connectionState,
  opponent,
  clockOffsetMs,
  onRetry,
  className,
}: ReconnectBannerProps) {
  const t = useTranslations('duel');
  const tAuth = useTranslations('auth');
  const opponentReconnectTarget = opponent && !opponent.connected ? opponent.reconnectBy : null;
  const opponentSecondsLeft = useCountdown(opponentReconnectTarget, clockOffsetMs);

  if (connectionState === 'auth_error') {
    const loginHref = `${ROUTES.login}?next=${encodeURIComponent(ROUTES.duelRoom(slug))}`;
    return (
      <div
        role="alert"
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 rounded-control border border-destructive/30 bg-destructive-soft px-4 py-3 text-body2-m text-destructive-soft-foreground',
          className,
        )}
      >
        <span>{t('errors.socketAuthFailed')}</span>
        <Button asChild size="sm" variant="outline">
          <Link href={loginHref}>{tAuth('signIn')}</Link>
        </Button>
      </div>
    );
  }

  if (connectionState === 'reconnecting') {
    return (
      <div
        role="status"
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 rounded-control border border-warning/30 bg-warning-soft px-4 py-3 text-body2-m text-warning-soft-foreground',
          className,
        )}
      >
        <div className="flex items-center gap-2">
          <WifiOff className="size-4 shrink-0" aria-hidden="true" />
          <span>{t('reconnectingTitle')}</span>
        </div>
        {onRetry ? (
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw className="size-3.5" aria-hidden="true" />
            <span>{t('reconnectButton')}</span>
          </Button>
        ) : null}
      </div>
    );
  }

  if (opponent && !opponent.connected) {
    const opponentName = opponent.name.trim() || t('seatLabel', { seat: opponent.seat });
    const displaySeconds = opponent.reconnectBy
      ? opponentSecondsLeft
      : DUEL_LIVE_RECONNECT_WINDOW_SECONDS;

    return (
      <div
        role="status"
        className={cn(
          'flex flex-wrap items-center gap-2 rounded-control border border-warning/30 bg-warning-soft px-4 py-3 text-body2-m text-warning-soft-foreground tabular-nums',
          className,
        )}
      >
        <WifiOff className="size-4 shrink-0" aria-hidden="true" />
        <span>{t('opponentDisconnected', { name: opponentName, seconds: displaySeconds })}</span>
      </div>
    );
  }

  return null;
}
