'use client';

import { Flag } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/shared/ui';
import { useToggleFlag } from '../model/use-toggle-flag';

export type ToggleFlagButtonProps = Readonly<{
  attemptId: string;
  position: number;
  flagged: boolean;
  disabled?: boolean | undefined;
  className?: string | undefined;
}>;

export function ToggleFlagButton({
  attemptId,
  position,
  flagged,
  disabled = false,
  className,
}: ToggleFlagButtonProps) {
  const t = useTranslations('practice');
  const { toggle, isPending } = useToggleFlag({ attemptId, position });
  const label = flagged ? t('unflagQuestion') : t('flagQuestion');

  return (
    <Button
      type="button"
      variant={flagged ? 'soft' : 'outline'}
      size="sm"
      aria-pressed={flagged}
      aria-label={label}
      loading={isPending}
      disabled={disabled}
      onClick={toggle}
      className={className}
    >
      <Flag className="size-4" aria-hidden="true" />
      <span className="hidden sm:inline">{label}</span>
    </Button>
  );
}
