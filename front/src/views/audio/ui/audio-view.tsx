'use client';

import { ExternalLink, FileText, Volume2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLectures, type AudioLecture, type LecturesResponse } from '@/entities/lecture';
import type { ShopItem } from '@/entities/shop-item';
import { buildOrderText, buildTelegramOrderUrl } from '@/features/order-shop-item';
import { CONTACTS, ROUTES, type AudioSpeechRate } from '@/shared/config';
import { Link, usePathname } from '@/shared/i18n';
import {
  cn,
  createSpeechController,
  formatThinSpace,
  hasVoiceForLang,
  isSpeechSupported,
  pickI18nText,
  type SpeechController,
  type SpeechStatus,
} from '@/shared/lib';
import {
  Badge,
  Button,
  Card,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/shared/ui';
import { AudioPlayer } from '@/widgets/audio-player';

export type AudioViewProps = Readonly<{
  initialData?: LecturesResponse | undefined;
  audioChannelItem?: ShopItem | undefined;
}>;

function subscribeVoices(onStoreChange: () => void): () => void {
  if (!isSpeechSupported()) {
    return () => undefined;
  }
  const synth = window.speechSynthesis;
  if (typeof synth.addEventListener !== 'function') {
    return () => undefined;
  }
  synth.addEventListener('voiceschanged', onStoreChange);
  return () => {
    if (typeof synth.removeEventListener === 'function') {
      synth.removeEventListener('voiceschanged', onStoreChange);
    }
  };
}

function subscribeNoop(): () => void {
  return () => undefined;
}

function getSpeechSupportedSnapshot(): boolean {
  return isSpeechSupported();
}

function getHasUzVoiceSnapshot(): boolean {
  return hasVoiceForLang('uz');
}

function getServerTrueSnapshot(): boolean {
  return true;
}

function AudioGridSkeleton({ loadingLabel }: { loadingLabel: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={loadingLabel} className="space-y-6">
      <Skeleton className="h-20 w-full rounded-card" />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-44 w-full rounded-card" />
        ))}
      </div>
    </div>
  );
}

export function AudioView({ initialData, audioChannelItem }: AudioViewProps) {
  const locale = useLocale();
  const t = useTranslations('audio');
  const tShop = useTranslations('shop');
  const tCommon = useTranslations('common');
  const pathname = usePathname();

  const speechSupported = useSyncExternalStore(
    subscribeNoop,
    getSpeechSupportedSnapshot,
    getServerTrueSnapshot,
  );
  const hasUzVoice = useSyncExternalStore(
    subscribeVoices,
    getHasUzVoiceSnapshot,
    getServerTrueSnapshot,
  );

  const { items, isPending, isError, refetch } = useLectures({ initialData });
  const lectures = [...items].sort((a, b) => a.sort - b.sort);

  const [activeTopicId, setActiveTopicId] = useState<string | null>(null);
  const [status, setStatus] = useState<SpeechStatus>('idle');
  const [rate, setRate] = useState<AudioSpeechRate>(1.0);

  const controllerRef = useRef<SpeechController | null>(null);
  const prevPathnameRef = useRef(pathname);

  useEffect(() => {
    const controller = createSpeechController({
      onStatusChange: (nextStatus) => setStatus(nextStatus),
    });
    controllerRef.current = controller;

    return () => {
      controller.stop();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      controllerRef.current?.stop();
    }
  }, [pathname]);

  const activeLecture = lectures.find((item) => item.topicId === activeTopicId) ?? null;
  const activeTitle = activeLecture ? pickI18nText(activeLecture.topicName, locale) : null;

  const handleListen = (lecture: AudioLecture) => {
    setActiveTopicId(lecture.topicId);
    const sortedParagraphs = [...lecture.paragraphs].sort((a, b) => a.position - b.position);
    const speechParagraphs = [
      pickI18nText(lecture.topicName, 'uz'),
      ...sortedParagraphs.flatMap((paragraph) => [
        pickI18nText(paragraph.heading, 'uz'),
        pickI18nText(paragraph.body, 'uz'),
      ]),
    ];

    controllerRef.current?.speakParagraphs(speechParagraphs, {
      lang: 'uz-UZ',
      rate,
    });
  };

  const handleRateChange = (nextRate: AudioSpeechRate) => {
    setRate(nextRate);
    controllerRef.current?.setRate(nextRate);
  };

  const channelHref = audioChannelItem
    ? buildTelegramOrderUrl(
        buildOrderText({
          title: pickI18nText(audioChannelItem.title, locale),
          price: tShop('price', { amount: formatThinSpace(audioChannelItem.priceUzs) }),
          greeting: tShop('orderDialog.orderTextPrefix'),
        }),
      )
    : CONTACTS.telegramUrl;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
        <p className="text-body-s text-muted-foreground">{t('subtitle')}</p>
        <p className="text-body2-s text-muted-foreground">
          {t('telegramChannelNote')}{' '}
          <a
            href={channelHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-sm font-medium text-primary underline underline-offset-4 hover:text-primary-hover focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
          >
            <span>{t('telegramChannelAction')}</span>
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        </p>
      </div>

      {isPending ? (
        <AudioGridSkeleton loadingLabel={tCommon('loading')} />
      ) : isError ? (
        <ErrorState
          title={t('loadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void refetch()}
        />
      ) : lectures.length === 0 ? (
        <EmptyState title={t('emptyTitle')} />
      ) : (
        <>
          <AudioPlayer
            title={activeTitle}
            status={status}
            rate={rate}
            speechSupported={speechSupported}
            hasUzVoice={hasUzVoice}
            onRateChange={handleRateChange}
            onPause={() => controllerRef.current?.pause()}
            onResume={() => controllerRef.current?.resume()}
            onStop={() => controllerRef.current?.stop()}
          />

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {lectures.map((lecture, index) => {
              const isCurrent = activeTopicId === lecture.topicId;
              const isPlayingCurrent = isCurrent && (status === 'playing' || status === 'paused');

              return (
                <Card
                  key={lecture.topicId}
                  className={cn(
                    'flex flex-col justify-between transition-colors duration-300 ease-out',
                    isPlayingCurrent && 'border-primary bg-primary-soft/20',
                  )}
                >
                  <CardHeader className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-label-m text-muted-foreground tabular-nums">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <Badge variant="accent" size="sm">
                          {t('freeSample')}
                        </Badge>
                      </div>
                      <span className="text-label-s text-muted-foreground tabular-nums">
                        {t('sectionsCount', { count: lecture.paragraphs.length })}
                      </span>
                    </div>

                    <CardTitle className="text-subtitle-m">
                      {pickI18nText(lecture.topicName, locale)}
                    </CardTitle>
                  </CardHeader>

                  <CardFooter className="gap-2 pt-0">
                    <Button
                      type="button"
                      size="sm"
                      variant={isPlayingCurrent ? 'soft' : 'default'}
                      disabled={!speechSupported}
                      onClick={() => handleListen(lecture)}
                    >
                      <Volume2 className="size-4" aria-hidden="true" />
                      <span>{t('listen')}</span>
                    </Button>

                    <Button asChild variant="outline" size="sm">
                      <Link href={ROUTES.courseTopic(lecture.topicId)}>
                        <FileText className="size-4" aria-hidden="true" />
                        <span>{t('readText')}</span>
                      </Link>
                    </Button>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
