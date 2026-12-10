'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { Slot } from 'radix-ui';
import {
  lazy,
  Suspense,
  type ComponentProps,
  type MouseEvent,
  type MouseEventHandler,
} from 'react';
import { cn } from '@/shared/lib';

const ButtonDisabledTooltip = lazy(() =>
  import('./button-disabled-tooltip').then((mod) => ({ default: mod.ButtonDisabledTooltip })),
);

export const buttonVariants = cva(
  [
    'relative inline-flex shrink-0 items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap',
    'transition-colors duration-300 ease-out select-none',
    'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
    'aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
  ],
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-press aria-disabled:hover:bg-primary',
        soft: 'bg-primary-soft text-primary-soft-foreground hover:bg-primary-soft-hover aria-disabled:hover:bg-primary-soft',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary-hover aria-disabled:hover:bg-secondary',
        accent:
          'bg-accent text-accent-foreground hover:bg-accent-hover aria-disabled:hover:bg-accent',
        destructive:
          'bg-destructive text-destructive-foreground hover:bg-destructive/90 aria-disabled:hover:bg-destructive',
        ghost:
          'bg-transparent text-foreground hover:bg-secondary aria-disabled:hover:bg-transparent',
        outline:
          'border border-input bg-card text-foreground hover:bg-secondary aria-disabled:hover:bg-card',
        link: 'bg-transparent text-primary underline-offset-4 hover:underline aria-disabled:no-underline',
      },
      size: {
        lg: 'h-11.5 px-5 text-body-l',
        default: 'h-10 px-4 text-body2-m',
        sm: 'h-8 px-3 text-label-m',
        icon: 'size-10 p-0',
        'icon-sm': 'size-8 p-0',
        'icon-lg': 'size-11.5 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export type ButtonProps = Omit<ComponentProps<'button'>, 'disabled'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean | undefined;
    loading?: boolean | undefined;
    disabled?: boolean | undefined;
    disabledReason?: string | undefined;
  };

export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  disabled = false,
  disabledReason,
  type = 'button',
  onClick,
  children,
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  const handleClick: MouseEventHandler<HTMLButtonElement> = (event) => {
    if (isDisabled) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };

  const handleSlotClick: MouseEventHandler<HTMLElement> = (event) => {
    if (isDisabled) {
      event.preventDefault();
      return;
    }
    onClick?.(event as MouseEvent<HTMLButtonElement>);
  };

  const buttonClasses = cn(buttonVariants({ variant, size }), className);

  const element = asChild ? (
    <Slot.Root
      className={buttonClasses}
      aria-disabled={isDisabled || undefined}
      aria-busy={loading || undefined}
      onClick={handleSlotClick}
      {...props}
    >
      {children}
    </Slot.Root>
  ) : (
    <button
      type={type}
      className={buttonClasses}
      aria-disabled={isDisabled || undefined}
      aria-busy={loading || undefined}
      onClick={handleClick}
      {...props}
    >
      <span
        className={cn(
          'inline-flex min-w-0 max-w-full items-center justify-center gap-2',
          loading && 'invisible',
        )}
      >
        {children}
      </span>
      {loading ? <Loader2 className="absolute size-4 animate-spin" aria-hidden="true" /> : null}
    </button>
  );

  if (isDisabled && disabledReason) {
    return (
      <Suspense fallback={element}>
        <ButtonDisabledTooltip reason={disabledReason}>{element}</ButtonDisabledTooltip>
      </Suspense>
    );
  }

  return element;
}
