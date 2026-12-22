import type { ReactNode } from 'react';
import { cn } from '@/shared/lib';

export type EmptyStateProps = {
  icon?: ReactNode | undefined;
  title: string;
  description?: string | undefined;
  action?: ReactNode | undefined;
  className?: string | undefined;
  titleAs?: 'h1' | 'h2' | 'h3' | undefined;
};

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  titleAs: Title = 'h3',
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-card border border-border bg-card px-6 py-10 text-center',
        className,
      )}
    >
      {icon ? (
        <div className="mb-3 inline-flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary">
          {icon}
        </div>
      ) : null}
      <Title className="text-subtitle-m text-foreground">{title}</Title>
      {description ? (
        <p className="mt-1.5 max-w-md text-body2-s text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
