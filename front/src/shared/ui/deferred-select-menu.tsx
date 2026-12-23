'use client';

import type { DeferredSelectProps } from './deferred-select';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';

export default function DeferredSelectMenu({
  value,
  options,
  onValueChange,
  className,
  ...triggerProps
}: DeferredSelectProps) {
  return (
    <Select value={value} onValueChange={onValueChange} defaultOpen>
      <SelectTrigger className={className} {...triggerProps}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
