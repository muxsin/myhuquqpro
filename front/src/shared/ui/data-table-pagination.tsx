'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/shared/lib';
import { Button } from './button';

export type DataTablePaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  previousLabel?: string | undefined;
  nextLabel?: string | undefined;
  summaryText?: string | undefined;
  className?: string | undefined;
};

export function DataTablePagination({
  page,
  pageSize,
  total,
  onPageChange,
  previousLabel = 'Previous',
  nextLabel = 'Next',
  summaryText,
  className,
}: DataTablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  const canGoPrev = page > 1;
  const canGoNext = page < totalPages;

  return (
    <nav
      aria-label="Pagination"
      className={cn('flex flex-wrap items-center justify-between gap-3', className)}
    >
      <span className="text-body2-s text-muted-foreground tabular-nums">
        {summaryText ?? `${page} / ${totalPages}`}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={!canGoPrev}
          onClick={() => onPageChange(page - 1)}
          aria-label={previousLabel}
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          <span>{previousLabel}</span>
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={!canGoNext}
          onClick={() => onPageChange(page + 1)}
          aria-label={nextLabel}
        >
          <span>{nextLabel}</span>
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
