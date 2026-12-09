'use client';

import { ArrowUpRight, Pause, Play } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { getSafeHttpUrl, type TickerLine } from '@/entities/site';
import { cn, pickI18nText } from '@/shared/lib';
import { Badge, Button } from '@/shared/ui';

export type NewsTickerProps = Readonly<{
  lines: readonly TickerLine[];
  className?: string | undefined;
}>;

const TICKER_MIN_DURATION_SECONDS = 15;
const TICKER_PX_PER_SECOND = 40;

export function NewsTicker({ lines, className }: NewsTickerProps) {
  const t = useTranslations('ticker');
  const locale = useLocale();
  const trackRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [durationSeconds, setDurationSeconds] = useState(TICKER_MIN_DURATION_SECONDS);

  useEffect(() => {
    if (lines.length === 0) {
      return;
    }
    const track = trackRef.current;
    if (!track) {
      return;
    }

    const updateDuration = () => {
      const halfWidth = track.scrollWidth / 2;
      if (halfWidth > 0) {
        setDurationSeconds(
          Math.max(TICKER_MIN_DURATION_SECONDS, Math.round(halfWidth / TICKER_PX_PER_SECOND)),
        );
      }
    };

    updateDuration();

    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(updateDuration);
    observer.observe(track);
    return () => observer.disconnect();
  }, [lines, locale]);

  if (lines.length === 0) {
    return null;
  }

  const renderGroup = (duplicate: boolean) =>
    lines.map((line, index) => {
      const text = pickI18nText(line.text, locale);
      const safeUrl = getSafeHttpUrl(line.url);

      return (
        <span
          key={`${duplicate ? 'dup' : 'orig'}-${index}`}
          aria-hidden={duplicate ? true : undefined}
          className={cn(
            'inline-flex shrink-0 items-center gap-2 pr-6',
            duplicate && 'ticker-duplicate',
          )}
        >
          <span className="size-1.5 shrink-0 rounded-pill bg-accent" aria-hidden="true" />
          {safeUrl ? (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              tabIndex={duplicate ? -1 : undefined}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-sm text-body2-m text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
            >
              <span>{text}</span>
              <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <span className="whitespace-nowrap text-body2-s text-foreground">{text}</span>
          )}
        </span>
      );
    });

  return (
    <div className={cn('mx-auto w-full max-w-content px-4 pt-2.5 md:px-6 lg:px-8', className)}>
      <div
        role="region"
        aria-label={t('regionLabel')}
        className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2 md:px-4"
      >
        <Badge variant="info" className="shrink-0">
          {t('badge')}
        </Badge>

        <div className="ticker-viewport flex-1 py-0.5">
          <div
            ref={trackRef}
            className="ticker-track"
            data-paused={paused ? 'true' : 'false'}
            style={{ '--ticker-duration': `${durationSeconds}s` } as CSSProperties}
          >
            {renderGroup(false)}
            {renderGroup(true)}
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-pressed={paused}
          aria-label={paused ? t('play') : t('pause')}
          onClick={() => setPaused((prev) => !prev)}
        >
          {paused ? (
            <Play className="size-4" aria-hidden="true" />
          ) : (
            <Pause className="size-4" aria-hidden="true" />
          )}
        </Button>
      </div>
    </div>
  );
}
