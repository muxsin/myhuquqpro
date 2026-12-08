'use client';

import { Check, Copy, Send } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { DEFAULT_SITE_URL, ROUTES } from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import { buildLocalePath, cn } from '@/shared/lib';
import { Button, Input, toast } from '@/shared/ui';

const subscribeEmpty = () => () => {};

function useClientOrigin(): string {
  return useSyncExternalStore(
    subscribeEmpty,
    () => window.location.origin,
    () => DEFAULT_SITE_URL,
  );
}

export type ShareDuelBoxProps = Readonly<{
  slug: string;
  className?: string | undefined;
}>;

export function ShareDuelBox({ slug, className }: ShareDuelBoxProps) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations('duel');
  const origin = useClientOrigin();
  const [copied, setCopied] = useState(false);

  const sharePath = buildLocalePath(ROUTES.duelRoom(slug), locale);
  const shareUrl = `${origin}${sharePath}`;
  const telegramHref = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(t('telegramShareText'))}`;

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = window.setTimeout(() => {
      setCopied(false);
    }, 2_000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        toast.success(t('linkCopied'));
        return;
      }
      toast.error(t('copyFailed'));
    } catch {
      toast.error(t('copyFailed'));
    }
  };

  return (
    <div className={cn('space-y-3', className)}>
      <div className="space-y-1">
        <p className="text-body-l text-foreground">{t('shareTitle')}</p>
        <p className="text-body2-s text-muted-foreground">{t('shareDescription')}</p>
      </div>

      <Input
        readOnly
        value={shareUrl}
        aria-label={t('shareLinkLabel')}
        onFocus={(event) => event.currentTarget.select()}
      />

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          variant="default"
          onClick={() => void handleCopy()}
          className="w-full sm:w-auto"
        >
          {copied ? (
            <Check className="size-4" aria-hidden="true" />
          ) : (
            <Copy className="size-4" aria-hidden="true" />
          )}
          <span>{copied ? t('linkCopied') : t('copyLink')}</span>
        </Button>

        <Button asChild variant="outline" className="w-full sm:w-auto">
          <a href={telegramHref} target="_blank" rel="noopener noreferrer">
            <Send className="size-4" aria-hidden="true" />
            <span>{t('shareTelegram')}</span>
          </a>
        </Button>
      </div>
    </div>
  );
}
