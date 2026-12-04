'use client';

import { cva } from 'class-variance-authority';
import { useTranslations } from 'next-intl';
import type { AttemptItemView } from '@/entities/attempt';
import { cn } from '@/shared/lib';

const questionCellVariants = cva(
  [
    'inline-flex size-7 items-center justify-center rounded-sm border text-label-m tabular-nums',
    'transition-colors duration-150 select-none',
    'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
  ],
  {
    variants: {
      cellState: {
        current: 'border-primary bg-primary text-primary-foreground',
        answered: 'border-primary/30 bg-primary-soft text-primary-soft-foreground',
        flagged: 'border-dashed border-warning bg-warning-soft text-warning-soft-foreground',
        empty: 'border-border bg-secondary text-muted-foreground hover:bg-secondary-hover',
      },
    },
    defaultVariants: {
      cellState: 'empty',
    },
  },
);

export type QuestionMapProps = Readonly<{
  items: readonly AttemptItemView[];
  currentPosition: number;
  onSelectPosition: (position: number) => void;
  className?: string | undefined;
}>;

export function QuestionMap({
  items,
  currentPosition,
  onSelectPosition,
  className,
}: QuestionMapProps) {
  const t = useTranslations('practice');

  return (
    <div
      role="navigation"
      aria-label={t('questionMapLabel')}
      className={cn('flex flex-wrap gap-1.5', className)}
    >
      {items.map((item) => {
        const isCurrent = item.position === currentPosition;
        const isAnswered = Boolean(item.answer);
        const cellState = isCurrent
          ? 'current'
          : item.flagged
            ? 'flagged'
            : isAnswered
              ? 'answered'
              : 'empty';

        return (
          <button
            key={item.questionId}
            type="button"
            aria-current={isCurrent ? 'step' : undefined}
            aria-label={t('questionItemLabel', { number: item.position + 1 })}
            data-state={cellState}
            onClick={() => onSelectPosition(item.position)}
            className={cn(
              questionCellVariants({ cellState }),
              isCurrent && item.flagged && 'ring-2 ring-warning',
            )}
          >
            {item.position + 1}
          </button>
        );
      })}
    </div>
  );
}
