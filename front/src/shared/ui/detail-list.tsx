import type { ReactNode } from 'react';
import { cn } from '@/shared/lib';

export type DetailListItem = {
  id?: string | undefined;
  label: ReactNode;
  value: ReactNode;
};

export type DetailListProps = {
  items: readonly DetailListItem[];
  columns?: 1 | 2 | undefined;
  divided?: boolean | undefined;
  className?: string | undefined;
};

export function DetailList({ items, columns = 1, divided = true, className }: DetailListProps) {
  return (
    <dl
      className={cn(
        columns === 2 ? 'grid grid-cols-1 gap-4 sm:grid-cols-2' : 'flex flex-col',
        columns === 1 && divided && 'divide-y divide-border',
        className,
      )}
    >
      {items.map((item, index) => (
        <div
          key={item.id ?? index}
          className={cn(
            'flex items-baseline justify-between gap-4',
            columns === 1 && 'py-3 first:pt-0 last:pb-0',
            columns === 2 && 'flex-col gap-1',
          )}
        >
          <dt className="text-body2-s text-muted-foreground">{item.label}</dt>
          <dd className="text-body2-m text-foreground tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
