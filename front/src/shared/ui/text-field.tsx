'use client';

import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/shared/lib';

export type TextFieldProps = Omit<ComponentProps<'input'>, 'placeholder'> & {
  label: string;
  error?: string | undefined;
  helperText?: string | undefined;
  endAdornment?: ReactNode | undefined;
  containerClassName?: string | undefined;
};

export function TextField({
  label,
  error,
  helperText,
  endAdornment,
  containerClassName,
  className,
  id,
  type = 'text',
  ...props
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;
  const hasError = Boolean(error);

  return (
    <div className={cn('w-full', containerClassName)}>
      <div className="relative">
        <input
          id={inputId}
          type={type}
          placeholder=" "
          aria-invalid={hasError || undefined}
          aria-describedby={error || helperText ? messageId : undefined}
          className={cn(
            'peer h-12 w-full rounded-control border border-input bg-card px-3 pt-4 pb-1 text-body2-m text-foreground',
            'transition-colors duration-300 ease-out',
            'focus-visible:border-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
            'aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-50',
            endAdornment && 'pr-11',
            className,
          )}
          {...props}
        />
        <label
          htmlFor={inputId}
          className={cn(
            'pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-body2-s text-placeholder',
            'transition-all duration-200 ease-out',
            'peer-focus:top-2 peer-focus:translate-y-0 peer-focus:text-caption peer-focus:text-primary',
            'peer-[:not(:placeholder-shown)]:top-2 peer-[:not(:placeholder-shown)]:translate-y-0 peer-[:not(:placeholder-shown)]:text-caption peer-[:not(:placeholder-shown)]:text-muted-foreground',
            hasError && 'text-destructive peer-focus:text-destructive',
          )}
        >
          {label}
        </label>
        {endAdornment ? (
          <div className="absolute right-2 top-1/2 -translate-y-1/2">{endAdornment}</div>
        ) : null}
      </div>
      {error ? (
        <p id={messageId} role="alert" className="mt-1.5 text-label-s text-destructive">
          {error}
        </p>
      ) : helperText ? (
        <p id={messageId} className="mt-1.5 text-label-s text-muted-foreground">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
