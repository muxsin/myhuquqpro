'use client';

import { Link2, Swords, Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { CreateDuelResponse, DuelMode } from '@/entities/duel';
import { useSession } from '@/entities/session';
import {
  DUEL_LINK_TTL_DAYS,
  DUEL_LIVE_SECONDS_PER_QUESTION,
  DUEL_LIVE_WAITING_TTL_MINUTES,
  DUEL_QUESTION_COUNT,
  ROUTES,
} from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormError,
  SegmentedControl,
  Skeleton,
} from '@/shared/ui';
import { useCreateDuel } from '../model/use-create-duel';

export type DuelInviteProps = Readonly<{
  className?: string | undefined;
  onCreated?: ((data: CreateDuelResponse) => void) | undefined;
}>;

export function DuelInvite({ className, onCreated }: DuelInviteProps) {
  const t = useTranslations('duel');
  const tAuth = useTranslations('auth');
  const tCommon = useTranslations('common');
  const [mode, setMode] = useState<DuelMode>('link');
  const { user, isLoading } = useSession();
  const { create, isPending, errorMessage } = useCreateDuel({ mode, onSuccess: onCreated });

  if (isLoading) {
    return (
      <div role="status" aria-busy="true" aria-label={tCommon('loading')}>
        <Skeleton className="h-56 w-full rounded-card" />
      </div>
    );
  }

  const isLive = mode === 'live';

  return (
    <Card className={cn('w-full', className)}>
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Swords className="size-5 text-primary" aria-hidden="true" />
            <CardTitle>{isLive ? t('modeLiveTitle') : t('modeLinkTitle')}</CardTitle>
          </div>
          <Badge variant="info" size="sm">
            {t('modeLabel')}
          </Badge>
        </div>
        <CardDescription>
          {isLive
            ? t('modeLiveDescription', {
                count: DUEL_QUESTION_COUNT,
                seconds: DUEL_LIVE_SECONDS_PER_QUESTION,
                minutes: DUEL_LIVE_WAITING_TTL_MINUTES,
              })
            : t('modeLinkDescription', {
                count: DUEL_QUESTION_COUNT,
                days: DUEL_LINK_TTL_DAYS,
              })}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <SegmentedControl
          aria-label={t('modeLabel')}
          value={mode}
          onValueChange={setMode}
          options={[
            { value: 'link', label: t('modeLinkTitle') },
            { value: 'live', label: t('modeLiveTitle') },
          ]}
        />

        <div className="rounded-xl border border-primary bg-primary-soft/40 p-4">
          <div className="flex items-center gap-2 text-body-l text-foreground">
            {isLive ? (
              <Zap className="size-4 text-primary" aria-hidden="true" />
            ) : (
              <Link2 className="size-4 text-primary" aria-hidden="true" />
            )}
            <span>{isLive ? t('modeLiveTitle') : t('modeLinkTitle')}</span>
          </div>
          <p className="mt-1 text-body2-s text-muted-foreground">
            {isLive
              ? t('modeLiveDescription', {
                  count: DUEL_QUESTION_COUNT,
                  seconds: DUEL_LIVE_SECONDS_PER_QUESTION,
                  minutes: DUEL_LIVE_WAITING_TTL_MINUTES,
                })
              : t('modeLinkDescription', {
                  count: DUEL_QUESTION_COUNT,
                  days: DUEL_LINK_TTL_DAYS,
                })}
          </p>
        </div>

        <FormError message={errorMessage} />

        {user ? (
          <Button
            type="button"
            size="lg"
            loading={isPending}
            onClick={create}
            className="w-full sm:w-auto"
          >
            {t('createButton')}
          </Button>
        ) : (
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-canvas p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-body-l text-foreground">{t('guestCreateTitle')}</p>
              <p className="text-body2-s text-muted-foreground">{t('guestCreateDescription')}</p>
            </div>
            <Button asChild size="lg" className="w-full shrink-0 sm:w-auto">
              <Link href={`${ROUTES.login}?next=${encodeURIComponent(ROUTES.duel)}`}>
                {tAuth('signIn')}
              </Link>
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
