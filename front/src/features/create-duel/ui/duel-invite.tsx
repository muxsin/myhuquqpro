'use client';

import { Link2, Swords } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { CreateDuelResponse } from '@/entities/duel';
import { useSession } from '@/entities/session';
import { DUEL_LINK_TTL_DAYS, DUEL_QUESTION_COUNT, ROUTES } from '@/shared/config';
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
  const { user, isLoading } = useSession();
  const { create, isPending, errorMessage } = useCreateDuel({ onSuccess: onCreated });

  if (isLoading) {
    return (
      <div role="status" aria-busy="true" aria-label={tCommon('loading')}>
        <Skeleton className="h-52 w-full rounded-card" />
      </div>
    );
  }

  return (
    <Card className={cn('w-full', className)}>
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Swords className="size-5 text-primary" aria-hidden="true" />
            <CardTitle>{t('modeLinkTitle')}</CardTitle>
          </div>
          <Badge variant="info" size="sm">
            {t('modeLabel')}
          </Badge>
        </div>
        <CardDescription>
          {t('modeLinkDescription', {
            count: DUEL_QUESTION_COUNT,
            days: DUEL_LINK_TTL_DAYS,
          })}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="rounded-xl border border-primary bg-primary-soft/40 p-4">
          <div className="flex items-center gap-2 text-body-l text-foreground">
            <Link2 className="size-4 text-primary" aria-hidden="true" />
            <span>{t('modeLinkTitle')}</span>
          </div>
          <p className="mt-1 text-body2-s text-muted-foreground">
            {t('modeLinkDescription', {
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
