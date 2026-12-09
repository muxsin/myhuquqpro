'use client';

import { Check, Copy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button, toast } from '@/shared/ui';

export type CopyCardButtonProps = Readonly<{
  cardNumber: string;
  className?: string | undefined;
}>;

export function CopyCardButton({ cardNumber, className }: CopyCardButtonProps) {
  const t = useTranslations('footer');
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
        await navigator.clipboard.writeText(cardNumber);
        setCopied(true);
        toast.success(t('cardCopied'));
        return;
      }
      toast.error(t('cardCopyFailed'));
    } catch {
      toast.error(t('cardCopyFailed'));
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
        <Copy className="size-4" aria-hidden="true" />
      )}
      <span>{copied ? t('cardCopiedButton') : t('copyCard')}</span>
    </Button>
  );
}
