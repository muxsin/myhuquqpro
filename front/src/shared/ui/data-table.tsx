import type { ReactNode } from 'react';
import { cn } from '@/shared/lib';
import { Skeleton } from './skeleton';

export type DataTableColumn<TData> = {
  id: string;
  header: ReactNode;
  cell: (row: TData) => ReactNode;
  align?: 'left' | 'center' | 'right' | undefined;
  headerClassName?: string | undefined;
  cellClassName?: string | undefined;
};

export type DataTableProps<TData> = {
  columns: readonly DataTableColumn<TData>[];
  data: readonly TData[];
  getRowKey: (row: TData, index: number) => string;
  loading?: boolean | undefined;
  loadingRows?: number | undefined;
  emptyState?: ReactNode | undefined;
  onRowClick?: ((row: TData) => void) | undefined;
  caption?: string | undefined;
  className?: string | undefined;
};

const ALIGN_CLASS: Record<'left' | 'center' | 'right', string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

export function DataTable<TData>({
  columns,
  data,
  getRowKey,
  loading = false,
  loadingRows = 5,
  emptyState,
  onRowClick,
  caption,
  className,
}: DataTableProps<TData>) {
  if (!loading && data.length === 0 && emptyState) {
    return <div className={className}>{emptyState}</div>;
  }

  return (
    <div
      className={cn(
        'relative w-full min-w-0 max-w-full overflow-x-auto rounded-card border border-border bg-card',
        className,
      )}
    >
      <table className="w-full border-collapse text-left">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr className="border-b border-border bg-canvas">
            {columns.map((column) => (
              <th
                key={column.id}
                scope="col"
                className={cn(
                  'px-4 py-3 text-label-m text-muted-foreground',
                  ALIGN_CLASS[column.align ?? 'left'],
                  column.headerClassName,
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {loading ? (
            Array.from({ length: loadingRows }, (_, rowIndex) => (
              <tr key={`skeleton-${rowIndex}`} aria-hidden="true">
                {columns.map((column) => (
                  <td key={column.id} className="px-4 py-3.5">
                    <Skeleton className="h-4 w-3/4" />
                  </td>
                ))}
              </tr>
            ))
          ) : data.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="px-4 py-8 text-center text-body2-s text-muted-foreground"
              >
                —
              </td>
            </tr>
          ) : (
            data.map((row, rowIndex) => (
              <tr
                key={getRowKey(row, rowIndex)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(
                  'transition-colors duration-200 ease-out',
                  onRowClick && 'cursor-pointer hover:bg-primary-soft/50',
                )}
              >
                {columns.map((column) => (
                  <td
                    key={column.id}
                    className={cn(
                      'px-4 py-3.5 text-body2-s text-foreground',
                      ALIGN_CLASS[column.align ?? 'left'],
                      column.cellClassName,
                    )}
                  >
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
