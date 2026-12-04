'use client';

import type { ComponentProps } from 'react';
import { Toaster as SonnerToaster, toast } from 'sonner';

export type ToasterProps = ComponentProps<typeof SonnerToaster>;

export function Toaster({ position = 'top-right', toastOptions, ...props }: ToasterProps) {
  return (
    <SonnerToaster
      theme="light"
      position={position}
      toastOptions={{
        ...toastOptions,
        classNames: {
          toast:
            'rounded-xl border border-border bg-card text-foreground shadow-toast font-sans text-body2-s',
          title: 'text-body2-m text-foreground',
          description: 'text-label-s text-muted-foreground',
          actionButton:
            'rounded-control bg-primary text-primary-foreground text-label-m px-3 py-1.5',
          cancelButton:
            'rounded-control bg-secondary text-secondary-foreground text-label-m px-3 py-1.5',
          ...toastOptions?.classNames,
        },
      }}
      {...props}
    />
  );
}

export { toast };
