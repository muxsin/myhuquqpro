'use client';

import { ExternalLink } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { DEV_FRAME_URL } from '@/shared/config/site';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { useFrameStatus } from '../model/use-frame-status';

export type DevFrameLabels = Readonly<{
  frameTitle: string;
  loadingLabel: string;
  fallbackTitle: string;
  fallbackDescription: string;
  fallbackAction: string;
}>;

type DevFrameProps = Readonly<{
  labels: DevFrameLabels;
}>;

const subscribeEmpty = () => () => {};

export function DevFrame({ labels }: DevFrameProps) {
  const mounted = useSyncExternalStore(
    subscribeEmpty,
    () => true,
    () => false,
  );
  const { status, handleLoad, handleError } = useFrameStatus();

  return (
    <div className="relative h-[calc(100dvh-48px)] w-full overflow-hidden bg-canvas">
      {mounted && status !== 'fallback' ? (
        <iframe
          title={labels.frameTitle}
          src={DEV_FRAME_URL}
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms"
          className="block h-full w-full border-0"
          onLoad={handleLoad}
          onError={handleError}
        />
      ) : null}

      {status === 'loading' ? (
        <div
          role="status"
          aria-live="polite"
          aria-label={labels.loadingLabel}
          className="absolute inset-0 z-10 flex flex-col gap-4 bg-canvas p-6"
        >
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-5 w-80 max-w-full" />
          <Skeleton className="min-h-0 flex-1 w-full rounded-card" />
        </div>
      ) : null}

      {status === 'fallback' ? (
        <div className="flex h-full w-full items-center justify-center p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>{labels.fallbackTitle}</CardTitle>
              <CardDescription>{labels.fallbackDescription}</CardDescription>
            </CardHeader>
            <CardContent>
              <a
                href={DEV_FRAME_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-control bg-primary px-4 text-body2-m font-medium whitespace-nowrap text-primary-foreground transition-colors duration-300 ease-out select-none hover:bg-primary-hover active:bg-primary-press focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                <span>{labels.fallbackAction}</span>
              </a>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
