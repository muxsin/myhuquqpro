'use client';

import { useTranslations } from 'next-intl';
import type { JoinDuelResponse } from '@/entities/duel';
import { cn } from '@/shared/lib';
import { Button, FormError } from '@/shared/ui';
import { useJoinDuel } from '../model/use-join-duel';

export type JoinDuelButtonProps = Readonly<{
  slug: string;
  label?: string | undefined;
  className?: string | undefined;
  onJoined?: ((data: JoinDuelResponse) => void) | undefined;
}>;

export function JoinDuelButton({ slug, label, className, onJoined }: JoinDuelButtonProps) {
  const t = useTranslations('duel');
  const { join, isPending, errorMessage } = useJoinDuel({ slug, onSuccess: onJoined });

  return (
    <div className={cn('space-y-3', className)}>
      <FormError message={errorMessage} />
      <Button
        type="button"
        size="lg"
        loading={isPending}
        onClick={join}
        className="w-full sm:w-auto"
      >
        {label ?? t('acceptChallenge')}
      </Button>
    </div>
  );
}
