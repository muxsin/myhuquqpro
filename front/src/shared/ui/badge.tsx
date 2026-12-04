import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/shared/lib';

export const badgeVariants = cva(
  'inline-flex shrink-0 items-center gap-1 rounded-pill font-semibold whitespace-nowrap',
  {
    variants: {
      variant: {
        success: 'bg-success-soft text-success-soft-foreground',
        warning: 'bg-warning-soft text-warning-soft-foreground',
        destructive: 'bg-destructive-soft text-destructive-soft-foreground',
        info: 'bg-primary-soft text-primary-soft-foreground',
        neutral: 'bg-secondary text-secondary-foreground',
        accent: 'bg-accent-soft text-accent-soft-foreground',
        solid: 'bg-primary text-primary-foreground',
      },
      size: {
        sm: 'px-2 py-0.5 text-caption',
        default: 'px-2.5 py-0.5 text-label-m',
      },
    },
    defaultVariants: {
      variant: 'neutral',
      size: 'default',
    },
  },
);

export type BadgeProps = ComponentProps<'span'> & VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, size, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant, size }), className)} {...props} />;
}
