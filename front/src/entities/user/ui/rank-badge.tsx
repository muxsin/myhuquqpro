import { createElement } from 'react';
import { getRankIcon } from '@/shared/config';
import { Badge, type BadgeProps } from '@/shared/ui';

export type RankBadgeProps = Readonly<{
  icon: string;
  label: string;
  variant?: BadgeProps['variant'];
  size?: BadgeProps['size'];
  className?: string | undefined;
}>;

export function RankBadge({
  icon,
  label,
  variant = 'info',
  size = 'default',
  className,
}: RankBadgeProps) {
  return (
    <Badge variant={variant} size={size} className={className}>
      {createElement(getRankIcon(icon), {
        className: 'size-3.5 shrink-0',
        'aria-hidden': true,
      })}
      <span>{label}</span>
    </Badge>
  );
}
