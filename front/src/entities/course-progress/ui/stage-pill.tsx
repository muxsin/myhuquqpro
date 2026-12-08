import { Check, Lock } from 'lucide-react';
import { cn } from '@/shared/lib';
import { Badge, type BadgeProps } from '@/shared/ui';

export type StagePillStatus = 'done' | 'open' | 'locked' | 'certified' | 'progress';

export type StagePillProps = Readonly<{
  status: StagePillStatus;
  label: string;
  className?: string | undefined;
}>;

const STATUS_VARIANTS: Readonly<Record<StagePillStatus, BadgeProps['variant']>> = {
  done: 'success',
  certified: 'accent',
  open: 'info',
  locked: 'neutral',
  progress: 'neutral',
};

export function StagePill({ status, label, className }: StagePillProps) {
  const showCheck = status === 'done' || status === 'certified';
  const showLock = status === 'locked';

  return (
    <Badge variant={STATUS_VARIANTS[status]} size="sm" className={cn('tabular-nums', className)}>
      {showCheck ? <Check className="size-3.5" aria-hidden="true" /> : null}
      {showLock ? <Lock className="size-3.5" aria-hidden="true" /> : null}
      <span>{label}</span>
    </Badge>
  );
}
