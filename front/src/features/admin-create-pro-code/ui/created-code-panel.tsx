'use client';

import { Check, Copy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, toast } from '@/shared/ui';

export type CreatedCodePanelProps = {
  code: string;
};

export function CreatedCodePanel({ code }: CreatedCodePanelProps) {
  const t = useTranslations('admin.proCodes.create');
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success(t('copied'));
    } catch {
      toast.error(t('copyFailed'));
    }
  };

  return (
    <div className="grid gap-3">
      <p
        role="status"
        className="rounded-control bg-warning-soft px-3.5 py-2.5 text-body2-m text-warning-soft-foreground"
      >
        {t('warning')}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border bg-canvas px-4 py-3">
        <code
          aria-label={t('codeLabel')}
          className="text-subtitle-m break-all text-foreground tabular-nums"
        >
          {code}
        </code>
        <Button type="button" variant="outline" size="sm" onClick={() => void handleCopy()}>
          {copied ? (
            <Check className="size-4" aria-hidden="true" />
          ) : (
            <Copy className="size-4" aria-hidden="true" />
          )}
          <span>{copied ? t('copied') : t('copy')}</span>
        </Button>
      </div>
    </div>
  );
}
