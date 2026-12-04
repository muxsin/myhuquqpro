'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { Progress as ProgressPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/shared/lib';

const progressIndicatorVariants = cva(
  'size-full flex-1 rounded-pill transition-transform duration-300 ease-out',
  {
    variants: {
      tone: {
        accent: 'bg-accent',
        primary: 'bg-primary',
        success: 'bg-success',
        warning: 'bg-warning',
        destructive: 'bg-destructive',
      },
    },
    defaultVariants: {
      tone: 'accent',
    },
  },
);

export type ProgressProps = ComponentProps<typeof ProgressPrimitive.Root> &
  VariantProps<typeof progressIndicatorVariants>;

export function Progress({ className, value = 0, tone, ...props }: ProgressProps) {
  const normalized = Math.min(100, Math.max(0, value ?? 0));

  return (
    <ProgressPrimitive.Root
      value={normalized}
      className={cn('relative h-2 w-full overflow-hidden rounded-pill bg-secondary', className)}
      {...props}
    >
      <ProgressPrimitive.Indicator
        className={progressIndicatorVariants({ tone })}
        style={{ transform: `translateX(-${100 - normalized}%)` }}
      />
    </ProgressPrimitive.Root>
  );
}
