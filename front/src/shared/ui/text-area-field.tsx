'use client';

import { useId, type ComponentProps } from 'react';
import { cn } from '@/shared/lib';

export type TextAreaFieldProps = Omit<ComponentProps<'textarea'>, 'placeholder'> & {
  label: string;
  error?: string | undefined;
  helperText?: string | undefined;
  containerClassName?: string | undefined;
};

export function TextAreaField({
  label,
  error,
  helperText,
  containerClassName,
  className,
  id,
  rows = 4,
  ...props
}: TextAreaFieldProps) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const messageId = `${textareaId}-message`;
  const hasError = Boolean(error);

  return (
    <div className={cn('w-full', containerClassName)}>
      <div className="relative">
        <textarea
          id={textareaId}
          rows={rows}
          placeholder=" "
          aria-invalid={hasError || undefined}
          aria-describedby={error || helperText ? messageId : undefined}
          className={cn(
            'peer min-h-24 w-full rounded-control border border-input bg-card px-3 pt-6 pb-2 text-body2-m text-foreground',
            'transition-colors duration-300 ease-out',
            'focus-visible:border-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
            'aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-50',
            className,
          )}
          {...props}
        />
        <label
          htmlFor={textareaId}
          className={cn(
            'pointer-events-none absolute left-3 top-3.5 text-body2-s text-placeholder',
            'transition-all duration-200 ease-out',
            'peer-focus:top-2 peer-focus:text-caption peer-focus:text-primary',
            'peer-[:not(:placeholder-shown)]:top-2 peer-[:not(:placeholder-shown)]:text-caption peer-[:not(:placeholder-shown)]:text-muted-foreground',
            hasError && 'text-destructive peer-focus:text-destructive',
          )}
        >
          {label}
        </label>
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
