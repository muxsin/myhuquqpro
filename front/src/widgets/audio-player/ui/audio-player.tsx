'use client';

import { Pause, Play, Square } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AUDIO_SPEECH_RATES, type AudioSpeechRate } from '@/shared/config';
import { cn, type SpeechStatus } from '@/shared/lib';
import { Badge, Button, Card, CardContent, SegmentedControl } from '@/shared/ui';

export type AudioPlayerProps = Readonly<{
  title: string | null;
  status: SpeechStatus;
  rate: AudioSpeechRate;
  speechSupported: boolean;
  hasUzVoice: boolean;
  onRateChange: (rate: AudioSpeechRate) => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  className?: string | undefined;
}>;

const STATUS_VARIANT_MAP: Readonly<
  Record<SpeechStatus, 'neutral' | 'success' | 'warning' | 'info'>
> = {
  idle: 'neutral',
  playing: 'success',
  paused: 'warning',
  ended: 'info',
  stopped: 'neutral',
};

export function AudioPlayer({
  title,
  status,
  rate,
  speechSupported,
  hasUzVoice,
  onRateChange,
  onPause,
  onResume,
  onStop,
  className,
}: AudioPlayerProps) {
  const t = useTranslations('audio');

  const speedOptions = AUDIO_SPEECH_RATES.map((value) => ({
    value: String(value),
    label: `${value}x`,
  }));

  const isActive = status === 'playing' || status === 'paused';

  return (
    <Card className={cn('w-full', className)}>
      <CardContent className="space-y-3 p-4 md:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <Badge variant={STATUS_VARIANT_MAP[status]}>{t(`status.${status}`)}</Badge>
            <p className="truncate text-subtitle-m text-foreground">{title ?? t('title')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              size="sm"
              aria-label={t('speedLabel')}
              options={speedOptions}
              value={String(rate)}
              onValueChange={(nextValue) => onRateChange(Number(nextValue) as AudioSpeechRate)}
            />

            {status === 'paused' ? (
              <Button type="button" size="sm" onClick={onResume} disabled={!speechSupported}>
                <Play className="size-4" aria-hidden="true" />
                <span>{t('resume')}</span>
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onPause}
                disabled={!speechSupported || status !== 'playing'}
              >
                <Pause className="size-4" aria-hidden="true" />
                <span>{t('pause')}</span>
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onStop}
              disabled={!speechSupported || !isActive}
            >
              <Square className="size-4" aria-hidden="true" />
              <span>{t('stop')}</span>
            </Button>
          </div>
        </div>

        {!speechSupported ? (
          <p
            role="status"
            className="rounded-control bg-warning-soft px-3 py-2 text-body2-s text-warning-soft-foreground"
          >
            {t('speechUnsupported')}
          </p>
        ) : !hasUzVoice ? (
          <p className="text-body2-s text-muted-foreground">{t('noUzVoiceNotice')}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
