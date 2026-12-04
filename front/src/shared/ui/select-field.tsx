'use client';

import { useId } from 'react';
import { cn } from '@/shared/lib';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';

export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean | undefined;
};

export type SelectFieldProps = {
  label: string;
  options: readonly SelectOption[];
  placeholder?: string | undefined;
  value?: string | undefined;
  defaultValue?: string | undefined;
  onValueChange?: ((value: string) => void) | undefined;
  error?: string | undefined;
  helperText?: string | undefined;
  disabled?: boolean | undefined;
  id?: string | undefined;
  name?: string | undefined;
  className?: string | undefined;
};

export function SelectField({
  label,
  options,
  placeholder,
  value,
  defaultValue,
  onValueChange,
  error,
  helperText,
  disabled = false,
  id,
  name,
  className,
}: SelectFieldProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const labelId = `${fieldId}-label`;
  const messageId = `${fieldId}-message`;
  const hasError = Boolean(error);

  return (
    <div className={cn('w-full', className)}>
      <label id={labelId} htmlFor={fieldId} className="mb-1.5 block text-label-m text-foreground">
        {label}
      </label>
      <Select
        disabled={disabled}
        {...(value !== undefined ? { value } : {})}
        {...(defaultValue !== undefined ? { defaultValue } : {})}
        {...(onValueChange !== undefined ? { onValueChange } : {})}
        {...(name !== undefined ? { name } : {})}
      >
        <SelectTrigger
          id={fieldId}
          aria-labelledby={labelId}
          aria-invalid={hasError || undefined}
          aria-describedby={error || helperText ? messageId : undefined}
          className="h-12"
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} disabled={option.disabled ?? false}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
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
