'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import type { KeyboardEvent } from 'react';
import { cn } from '@/shared/lib';

const segmentedTrackVariants = cva('inline-flex items-center rounded-control bg-secondary p-1', {
  variants: {
    size: {
      sm: 'gap-0.5',
      default: 'gap-1',
    },
  },
  defaultVariants: {
    size: 'default',
  },
});

const segmentedItemVariants = cva(
  [
    'inline-flex items-center justify-center rounded-md font-medium whitespace-nowrap',
    'transition-colors duration-300 ease-out select-none',
    'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
  ],
  {
    variants: {
      size: {
        sm: 'h-7 px-2.5 text-label-m',
        default: 'h-8 px-3 text-body2-m',
      },
      active: {
        true: 'bg-card text-foreground',
        false: 'text-muted-foreground hover:text-foreground',
      },
    },
    defaultVariants: {
      size: 'default',
      active: false,
    },
  },
);

export type SegmentedControlOption<T extends string> = {
  value: T;
  label: string;
  disabled?: boolean | undefined;
};

export type SegmentedControlProps<T extends string> = VariantProps<
  typeof segmentedTrackVariants
> & {
  options: readonly SegmentedControlOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  'aria-label'?: string | undefined;
  'aria-labelledby'?: string | undefined;
  className?: string | undefined;
};

export function SegmentedControl<T extends string>({
  options,
  value,
  onValueChange,
  size,
  className,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}: SegmentedControlProps<T>) {
  const enabledOptions = options.filter((option) => !option.disabled);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentValue: T) => {
    if (enabledOptions.length === 0) {
      return;
    }
    const currentIndex = enabledOptions.findIndex((option) => option.value === currentValue);
    if (currentIndex === -1) {
      return;
    }

    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % enabledOptions.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + enabledOptions.length) % enabledOptions.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = enabledOptions.length - 1;
    }

    if (nextIndex !== null) {
      const target = enabledOptions[nextIndex];
      if (target) {
        event.preventDefault();
        onValueChange(target.value);
      }
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={cn(segmentedTrackVariants({ size }), className)}
    >
      {options.map((option) => {
        const isActive = option.value === value;
        const isDisabled = Boolean(option.disabled);

        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            aria-disabled={isDisabled || undefined}
            tabIndex={isActive ? 0 : -1}
            onClick={() => {
              if (!isDisabled && !isActive) {
                onValueChange(option.value);
              }
            }}
            onKeyDown={(event) => handleKeyDown(event, option.value)}
            className={cn(
              segmentedItemVariants({ size, active: isActive }),
              isDisabled && 'cursor-not-allowed opacity-50',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
