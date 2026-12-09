'use client';

import { Play, X } from 'lucide-react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { youtubeEmbedUrl, youtubeThumbUrl, type VideoItem } from '@/entities/video';
import { cn, pickI18nText } from '@/shared/lib';
import { Badge, Button, Card, CardFooter, CardHeader, CardTitle } from '@/shared/ui';

export type VideoCardProps = Readonly<{
  video: VideoItem;
  isActive: boolean;
  onPlay: (id: string) => void;
  onClose: () => void;
  className?: string | undefined;
}>;

export function VideoCard({ video, isActive, onPlay, onClose, className }: VideoCardProps) {
  const locale = useLocale();
  const t = useTranslations('video');

  const title = pickI18nText(video.title, locale);
  const topicLabel = video.topicName ? pickI18nText(video.topicName, locale) : null;

  return (
    <Card className={cn('flex flex-col overflow-hidden', className)}>
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-secondary">
        {isActive ? (
          <iframe
            src={youtubeEmbedUrl(video.youtubeId)}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="size-full border-0"
          />
        ) : (
          <button
            type="button"
            onClick={() => onPlay(video.id)}
            aria-label={`${t('play')}: ${title}`}
            className="group relative block size-full focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
          >
            <Image
              src={youtubeThumbUrl(video.youtubeId)}
              alt={title}
              width={480}
              height={360}
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              className="size-full object-cover"
            />
            <span className="absolute inset-0 flex items-center justify-center bg-foreground/20 transition-colors duration-300 ease-out group-hover:bg-foreground/30">
              <span className="inline-flex size-12 items-center justify-center rounded-pill bg-card text-primary">
                <Play className="size-5 fill-current" aria-hidden="true" />
              </span>
            </span>
          </button>
        )}
      </div>

      <CardHeader className="flex-1 space-y-2">
        {topicLabel ? (
          <Badge variant="info" size="sm" className="w-fit">
            {topicLabel}
          </Badge>
        ) : null}
        <CardTitle className="text-subtitle-m">{title}</CardTitle>
      </CardHeader>

      <CardFooter className="pt-0">
        {isActive ? (
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            <X className="size-4" aria-hidden="true" />
            <span>{t('closePlayer')}</span>
          </Button>
        ) : (
          <Button type="button" size="sm" onClick={() => onPlay(video.id)}>
            <Play className="size-4" aria-hidden="true" />
            <span>{t('play')}</span>
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
