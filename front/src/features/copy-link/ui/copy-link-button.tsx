'use client';

import { Check, Link2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { toastError, toastSuccess } from '@/shared/lib';
import { Button } from '@/shared/ui';

export type CopyLinkButtonProps = Readonly<{
  url: string;
  className?: string | undefined;
}>;

export function CopyLinkButton({ url, className }: CopyLinkButtonProps) {
  const t = useTranslations('articles');
  const [copied, setCopied] = useState(false);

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
        await navigator.clipboard.writeText(url);
        setCopied(true);
        void toastSuccess(t('linkCopied'));
        return;
      }
      void toastError(t('copyFailed'));
    } catch {
      void toastError(t('copyFailed'));
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={className}
      onClick={() => void handleCopy()}
    >
      {copied ? (
        <Check className="size-4" aria-hidden="true" />
      ) : (
        <Link2 className="size-4" aria-hidden="true" />
      )}
      <span>{copied ? t('linkCopied') : t('copyLink')}</span>
    </Button>
  );
}
