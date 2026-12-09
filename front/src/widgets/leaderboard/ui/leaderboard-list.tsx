'use client';

import { useTranslations } from 'next-intl';
import type { LeaderboardEntry, LeaderboardResponse } from '@/entities/attempt';
import { useSession } from '@/entities/session';
import { RankBadge } from '@/entities/user';
import { cn, formatThinSpace } from '@/shared/lib';
import {
  Avatar,
  AvatarFallback,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/shared/ui';
import { useLeaderboard } from '../model/use-leaderboard';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  const first = parts[0]?.[0] ?? '';
  const second = parts.length > 1 ? (parts[1]?.[0] ?? '') : '';
  return `${first}${second}`.toUpperCase();
}

type LeaderboardRowProps = Readonly<{
  entry: LeaderboardEntry;
  highlighted: boolean;
  percentText: string | null;
  xpText: string;
}>;

function LeaderboardRow({ entry, highlighted, percentText, xpText }: LeaderboardRowProps) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 rounded-control border px-3 py-2.5',
        highlighted ? 'border-primary/40 bg-primary-soft' : 'border-border bg-card',
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="w-6 shrink-0 text-center text-body2-m text-muted-foreground tabular-nums">
          {entry.position}
        </span>
        <Avatar size="sm">
          <AvatarFallback>{getInitials(entry.name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 space-y-0.5">
          <p className="truncate text-body2-m text-foreground">{entry.name}</p>
          <RankBadge icon={entry.rank.icon} label={entry.rank.label} size="sm" variant="neutral" />
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {percentText ? (
          <Badge variant="neutral" size="sm" className="hidden tabular-nums sm:inline-flex">
            {percentText}
          </Badge>
        ) : null}
        <span className="text-body2-m font-semibold text-foreground tabular-nums">{xpText}</span>
      </div>
    </div>
  );
}

export type LeaderboardListProps = Readonly<{
  initialData?: LeaderboardResponse | undefined;
  className?: string | undefined;
}>;

export function LeaderboardList({ initialData, className }: LeaderboardListProps) {
  const t = useTranslations('practice');
  const tCommon = useTranslations('common');
  const { user } = useSession();
  const { data, isLoading, isError, refetch } = useLeaderboard({ initialData });

  if (isLoading) {
    return (
      <Card role="status" className={className} aria-busy="true" aria-label={tCommon('loading')}>
        <CardHeader>
          <Skeleton className="h-6 w-48" />
        </CardHeader>
        <CardContent className="space-y-2.5">
          {Array.from({ length: 5 }, (_, idx) => (
            <Skeleton key={idx} className="h-14 w-full rounded-control" />
          ))}
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <ErrorState
        title={t('errors.actionFailed')}
        retryLabel={tCommon('retry')}
        onRetry={() => void refetch()}
        className={className}
      />
    );
  }

  const items = data?.items ?? [];
  const myPlace = data?.myPlace ?? null;
  const showSeparateMyPlace =
    myPlace !== null && !items.some((entry) => entry.userId === myPlace.userId);

  if (items.length === 0) {
    return (
      <EmptyState
        title={t('leaderboardEmpty')}
        description={t('leaderboardEmptyHint')}
        className={className}
      />
    );
  }

  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <CardTitle>{t('leaderboardTitle')}</CardTitle>
        <Badge variant="info" size="sm">
          {t('leaderboardTop')}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-2">
        {items.map((entry) => (
          <LeaderboardRow
            key={entry.userId}
            entry={entry}
            highlighted={Boolean(user && entry.userId === user.id)}
            percentText={
              entry.bestPercent !== null
                ? t('leaderboardPercent', { percent: entry.bestPercent })
                : null
            }
            xpText={t('leaderboardXp', { xp: formatThinSpace(entry.xp) })}
          />
        ))}

        {showSeparateMyPlace && myPlace ? (
          <div className="space-y-1.5 border-t border-border pt-3">
            <p className="text-label-m text-muted-foreground">{t('leaderboardMyPlace')}</p>
            <LeaderboardRow
              entry={myPlace}
              highlighted
              percentText={
                myPlace.bestPercent !== null
                  ? t('leaderboardPercent', { percent: myPlace.bestPercent })
                  : null
              }
              xpText={t('leaderboardXp', { xp: formatThinSpace(myPlace.xp) })}
            />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
