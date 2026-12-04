'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { Avatar as AvatarPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/shared/lib';

const avatarVariants = cva(
  'relative flex shrink-0 overflow-hidden rounded-pill border border-border bg-primary-soft',
  {
    variants: {
      size: {
        sm: 'size-8 text-caption',
        default: 'size-10 text-label-m',
        lg: 'size-12 text-body2-m',
      },
    },
    defaultVariants: {
      size: 'default',
    },
  },
);

export type AvatarProps = ComponentProps<typeof AvatarPrimitive.Root> &
  VariantProps<typeof avatarVariants>;

export function Avatar({ className, size, ...props }: AvatarProps) {
  return <AvatarPrimitive.Root className={cn(avatarVariants({ size }), className)} {...props} />;
}

export function AvatarImage({ className, ...props }: ComponentProps<typeof AvatarPrimitive.Image>) {
  return (
    <AvatarPrimitive.Image
      className={cn('aspect-square size-full object-cover', className)}
      {...props}
    />
  );
}

export function AvatarFallback({
  className,
  ...props
}: ComponentProps<typeof AvatarPrimitive.Fallback>) {
  return (
    <AvatarPrimitive.Fallback
      className={cn(
        'flex size-full items-center justify-center rounded-pill bg-primary-soft font-semibold text-primary-soft-foreground',
        className,
      )}
      {...props}
    />
  );
}
