'use client';

import { Search, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type ComponentProps } from 'react';
import { cn } from '@/shared/lib';

export type SearchInputProps = Omit<
  ComponentProps<'input'>,
  'type' | 'value' | 'defaultValue' | 'onChange'
> & {
  value?: string | undefined;
  defaultValue?: string | undefined;
  debounceMs?: number | undefined;
  onSearch?: ((value: string) => void) | undefined;
  onValueChange?: ((value: string) => void) | undefined;
  clearLabel?: string | undefined;
};

export function SearchInput({
  value,
  defaultValue = '',
  debounceMs = 500,
  onSearch,
  onValueChange,
  clearLabel = 'Clear',
  className,
  ...props
}: SearchInputProps) {
  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState(defaultValue);
  const currentValue = isControlled ? value : internalValue;

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSearchRef = useRef(onSearch);
  const lastInternalRef = useRef(value ?? defaultValue);

  useEffect(() => {
    onSearchRef.current = onSearch;
  }, [onSearch]);

  useEffect(() => {
    if (!isControlled) {
      return;
    }
    if (value !== lastInternalRef.current) {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      lastInternalRef.current = value;
    }
  }, [isControlled, value]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const scheduleSearch = (nextValue: string) => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      onSearchRef.current?.(nextValue);
    }, debounceMs);
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextValue = event.target.value;
    lastInternalRef.current = nextValue;
    if (!isControlled) {
      setInternalValue(nextValue);
    }
    onValueChange?.(nextValue);
    scheduleSearch(nextValue);
  };

  const handleClear = () => {
    lastInternalRef.current = '';
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!isControlled) {
      setInternalValue('');
    }
    onValueChange?.('');
    onSearchRef.current?.('');
  };

  return (
    <div className={cn('relative w-full', className)}>
      <Search
        className="pointer-events-none absolute left-3 top-1/2 size-4.5 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <input
        type="search"
        value={currentValue}
        onChange={handleChange}
        className={cn(
          'h-10 w-full rounded-control border border-transparent bg-secondary pr-9 pl-9.5 text-body2-s text-foreground',
          'placeholder:text-placeholder transition-colors duration-300 ease-out',
          'focus-visible:border-primary focus-visible:bg-card focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
          '[&::-webkit-search-cancel-button]:hidden',
        )}
        {...props}
      />
      {currentValue ? (
        <button
          type="button"
          onClick={handleClear}
          aria-label={clearLabel}
          className="absolute right-1.5 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground transition-colors duration-300 ease-out hover:bg-secondary-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
