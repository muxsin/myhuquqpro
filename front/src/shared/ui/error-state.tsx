'use client';

import { AlertTriangle, RotateCcw } from 'lucide-react';
import { cn } from '@/shared/lib';
import { Button } from './button';

export type ErrorStateProps = {
  title?: string | undefined;
  description?: string | undefined;
  retryLabel?: string | undefined;
  onRetry?: (() => void) | undefined;
  className?: string | undefined;
  titleAs?: 'h1' | 'h2' | 'h3' | undefined;
};

export function ErrorState({
  title = 'Something went wrong',
  description,
  retryLabel = 'Try again',
  onRetry,
  className,
  titleAs: Title = 'h3',
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-card border border-border bg-card px-6 py-10 text-center',
        className,
      )}
    >
      <div className="mb-3 inline-flex size-11 items-center justify-center rounded-xl bg-destructive-soft text-destructive-soft-foreground">
        <AlertTriangle className="size-5" aria-hidden="true" />
      </div>
      <Title className="text-subtitle-m text-foreground">{title}</Title>
      {description ? (
        <p className="mt-1.5 max-w-md text-body2-s text-muted-foreground">{description}</p>
      ) : null}
      {onRetry ? (
        <Button variant="outline" size="default" className="mt-5" onClick={onRetry}>
          <RotateCcw className="size-4" aria-hidden="true" />
          <span>{retryLabel}</span>
        </Button>
      ) : null}
    </div>
  );
}
