import type { ComponentProps } from 'react';
import { cn } from '@/shared/lib';

export type InputProps = ComponentProps<'input'>;

export function Input({ className, type = 'text', ...props }: InputProps) {
  return (
    <input
      type={type}
      className={cn(
        'h-10 w-full rounded-control border border-input bg-card px-3 text-body2-s text-foreground',
        'placeholder:text-placeholder transition-colors duration-300 ease-out',
        'focus-visible:border-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
        'aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}
