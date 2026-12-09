'use client';

import { ExternalLink } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { DEV_FRAME_URL } from '@/shared/config';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from '@/shared/ui';
import { useFrameStatus } from '../model/use-frame-status';

const subscribeEmpty = () => () => {};

export function DevFrame() {
  const t = useTranslations('dev');
  const mounted = useSyncExternalStore(
    subscribeEmpty,
    () => true,
    () => false,
  );
  const { status, handleLoad, handleError } = useFrameStatus();

  const handleFrameLoad = () => {
    if (
      typeof performance !== 'undefined' &&
      typeof performance.getEntriesByType === 'function' &&
      performance.getEntriesByType('navigation').length > 0
    ) {
      const hasFrameEntry =
        performance.getEntriesByName(DEV_FRAME_URL).length > 0 ||
        performance
          .getEntriesByType('resource')
          .some((entry) => entry.name.startsWith(DEV_FRAME_URL));
      if (!hasFrameEntry) {
        return;
      }
    }

    handleLoad();
  };

  return (
    <div className="relative h-[calc(100dvh-48px)] w-full overflow-hidden bg-canvas">
      {mounted && status !== 'fallback' ? (
        <iframe
          title={t('frameTitle')}
          src={DEV_FRAME_URL}
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms"
          className="block h-full w-full border-0"
          onLoad={handleFrameLoad}
          onError={handleError}
        />
      ) : null}

      {status === 'loading' ? (
        <div
          role="status"
          aria-live="polite"
          aria-label={t('loadingLabel')}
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
              <CardTitle>{t('fallbackTitle')}</CardTitle>
              <CardDescription>{t('fallbackDescription')}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild>
                <a href={DEV_FRAME_URL} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                  <span>{t('fallbackAction')}</span>
                </a>
              </Button>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
