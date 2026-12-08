'use client';

import { useTranslations } from 'next-intl';
import { Badge, type BadgeProps } from '@/shared/ui';

export type ProBadgeProps = Readonly<{
  active: boolean;
  size?: BadgeProps['size'] | undefined;
  className?: string | undefined;
}>;

export function ProBadge({ active, size = 'default', className }: ProBadgeProps) {
  const t = useTranslations('pro');

  return (
    <Badge variant={active ? 'accent' : 'neutral'} size={size} className={className}>
      {active ? t('badge') : t('free')}
    </Badge>
  );
}
