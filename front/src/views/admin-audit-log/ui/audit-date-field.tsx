'use client';

import { useId } from 'react';
import { Input } from '@/shared/ui';

type AuditDateFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

export function AuditDateField({ label, value, onChange }: AuditDateFieldProps) {
  const id = useId();

  return (
    <div className="w-full">
      <label htmlFor={id} className="mb-1.5 block text-label-m text-foreground">
        {label}
      </label>
      <Input
        id={id}
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-12"
      />
    </div>
  );
}
