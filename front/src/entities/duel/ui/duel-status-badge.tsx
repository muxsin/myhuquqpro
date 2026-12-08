'use client';

import { useTranslations } from 'next-intl';
import { Badge, type BadgeProps } from '@/shared/ui';
import type { DuelStatus } from '../model/schemas';

const STATUS_VARIANTS: Readonly<Record<DuelStatus, BadgeProps['variant']>> = {
  waiting: 'info',
  in_progress: 'warning',
  finished: 'success',
  expired: 'neutral',
  abandoned: 'destructive',
};

export type DuelStatusBadgeProps = Readonly<{
  status: DuelStatus;
  size?: BadgeProps['size'] | undefined;
  className?: string | undefined;
}>;

export function DuelStatusBadge({ status, size = 'default', className }: DuelStatusBadgeProps) {
  const t = useTranslations('duel.statuses');

  return (
    <Badge variant={STATUS_VARIANTS[status]} size={size} className={className}>
      {t(status)}
    </Badge>
  );
}
