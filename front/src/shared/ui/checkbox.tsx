'use client';

import { Check } from 'lucide-react';
import { Checkbox as CheckboxPrimitive } from 'radix-ui';
import { useId, type ComponentProps } from 'react';
import { cn } from '@/shared/lib';

export type CheckboxProps = ComponentProps<typeof CheckboxPrimitive.Root> & {
  label?: string | undefined;
};

export function Checkbox({ className, label, id, ...props }: CheckboxProps) {
  const generatedId = useId();
  const checkboxId = id ?? generatedId;

  const control = (
    <CheckboxPrimitive.Root
      id={checkboxId}
      className={cn(
        'peer inline-flex size-4.5 shrink-0 items-center justify-center rounded-sm border border-input bg-card text-primary-foreground',
        'transition-colors duration-300 ease-out',
        'data-[state=checked]:border-primary data-[state=checked]:bg-primary',
        'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
        <Check className="size-3.5 stroke-[2.5]" aria-hidden="true" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );

  if (!label) {
    return control;
  }

  return (
    <div className="inline-flex items-center gap-2.5">
      {control}
      <label
        htmlFor={checkboxId}
        className="cursor-pointer text-body2-s text-foreground select-none peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
      >
        {label}
      </label>
    </div>
  );
}
