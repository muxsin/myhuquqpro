'use client';

import { ChevronDown } from 'lucide-react';
import { lazy, Suspense, useState, type KeyboardEvent } from 'react';
import { cn } from '@/shared/lib';
import { SELECT_TRIGGER_CLASS } from './select-trigger-class';

const loadMenu = () => import('./deferred-select-menu');
const DeferredSelectMenu = lazy(loadMenu);

export type DeferredSelectProps = Readonly<{
  value: string;
  options: readonly Readonly<{ value: string; label: string }>[];
  onValueChange: (value: string) => void;
  id?: string | undefined;
  'aria-labelledby'?: string | undefined;
  'aria-describedby'?: string | undefined;
  className?: string | undefined;
}>;

export function DeferredSelect(props: DeferredSelectProps) {
  const [activated, setActivated] = useState(false);
  const { value, options, className } = props;

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setActivated(true);
    }
  };

  const placeholder = (
    <button
      type="button"
      role="combobox"
      aria-expanded={false}
      aria-controls={undefined}
      id={props.id}
      aria-labelledby={props['aria-labelledby']}
      aria-describedby={props['aria-describedby']}
      className={cn(SELECT_TRIGGER_CLASS, className)}
      onPointerEnter={() => void loadMenu()}
      onFocus={() => void loadMenu()}
      onClick={() => setActivated(true)}
      onKeyDown={handleKeyDown}
    >
      <span>{options.find((option) => option.value === value)?.label}</span>
      <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
  );

  if (!activated) {
    return placeholder;
  }

  return (
    <Suspense fallback={placeholder}>
      <DeferredSelectMenu {...props} />
    </Suspense>
  );
}
