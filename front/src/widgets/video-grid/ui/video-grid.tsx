'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import type { TopicSummary } from '@/entities/topic';
import type { VideoItem } from '@/entities/video';
import { VideoCard } from '@/features/play-video';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn, pickI18nText } from '@/shared/lib';
import { Button, EmptyState } from '@/shared/ui';

export type VideoGridProps = Readonly<{
  videos: readonly VideoItem[];
  topics: readonly TopicSummary[];
  className?: string | undefined;
}>;

export function VideoGrid({ videos, topics, className }: VideoGridProps) {
  const locale = useLocale();
  const t = useTranslations('video');

  const [selectedTopic, setSelectedTopic] = useState<string>('all');
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);

  const sortedTopics = [...topics].sort((a, b) => a.sort - b.sort);
  const filteredVideos =
    selectedTopic === 'all' ? videos : videos.filter((video) => video.topicId === selectedTopic);

  const handleSelectTopic = (topicId: string) => {
    setSelectedTopic(topicId);
    setActiveVideoId(null);
  };

  return (
    <div className={cn('space-y-6', className)}>
      <div role="group" aria-label={t('filterLabel')} className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant={selectedTopic === 'all' ? 'soft' : 'outline'}
          size="sm"
          aria-pressed={selectedTopic === 'all'}
          className="rounded-pill"
          onClick={() => handleSelectTopic('all')}
        >
          {t('allTopics')}
        </Button>
        {sortedTopics.map((topic) => {
          const isSelected = selectedTopic === topic.id;
          return (
            <Button
              key={topic.id}
              type="button"
              variant={isSelected ? 'soft' : 'outline'}
              size="sm"
              aria-pressed={isSelected}
              className="rounded-pill"
              onClick={() => handleSelectTopic(topic.id)}
            >
              {pickI18nText(topic.name, locale)}
            </Button>
          );
        })}
      </div>

      {filteredVideos.length === 0 ? (
        <EmptyState
          title={t('emptyTitle')}
          description={t('emptyDescription')}
          action={
            <Button asChild variant="outline">
              <Link href={ROUTES.tests}>{t('goToTests')}</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filteredVideos.map((video) => (
            <VideoCard
              key={video.id}
              video={video}
              isActive={activeVideoId === video.id}
              onPlay={(id) => setActiveVideoId(id)}
              onClose={() => setActiveVideoId(null)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
