import { AlertCircle } from 'lucide-react';
import { cn } from '@/shared/lib';

export type FormErrorProps = {
  message?: string | null | undefined;
  className?: string | undefined;
};

export function FormError({ message, className }: FormErrorProps) {
  if (!message) {
    return null;
  }

  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-2.5 rounded-control border border-destructive/20 bg-destructive-soft px-3.5 py-2.5 text-body2-s text-destructive-soft-foreground',
        className,
      )}
    >
      <AlertCircle className="mt-0.5 size-4.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
