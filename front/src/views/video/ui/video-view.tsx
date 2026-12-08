'use client';

import { useTranslations } from 'next-intl';
import { useTopics, type TopicsResponse } from '@/entities/topic';
import { useVideos, type VideosResponse } from '@/entities/video';
import { ErrorState, Skeleton } from '@/shared/ui';
import { VideoGrid } from '@/widgets/video-grid';

export type VideoViewProps = Readonly<{
  initialVideos?: VideosResponse | undefined;
  initialTopics?: TopicsResponse | undefined;
}>;

function VideoGridSkeleton({ loadingLabel }: { loadingLabel: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={loadingLabel} className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-8 w-24 rounded-pill" />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-72 w-full rounded-card" />
        ))}
      </div>
    </div>
  );
}

export function VideoView({ initialVideos, initialTopics }: VideoViewProps) {
  const t = useTranslations('video');
  const tCommon = useTranslations('common');

  const { items, isPending, isError, refetch } = useVideos({ initialData: initialVideos });
  const { topics: fetchedTopics } = useTopics();
  const topics = fetchedTopics.length > 0 ? fetchedTopics : (initialTopics?.topics ?? []);

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
        <p className="text-body-s text-muted-foreground">{t('subtitle')}</p>
      </div>

      {isPending ? (
        <VideoGridSkeleton loadingLabel={tCommon('loading')} />
      ) : isError ? (
        <ErrorState
          title={t('loadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void refetch()}
        />
      ) : (
        <VideoGrid videos={items} topics={topics} />
      )}
    </div>
  );
}
