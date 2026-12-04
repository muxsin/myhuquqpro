'use client';

import { Star } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui';
import { useToggleSaved } from '../model/use-toggle-saved';

export type ToggleSavedButtonProps = Readonly<{
  questionId: string;
  initialSaved?: boolean | undefined;
  onToggled?: ((saved: boolean) => void) | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
}>;

export function ToggleSavedButton({
  questionId,
  initialSaved = false,
  onToggled,
  disabled = false,
  className,
}: ToggleSavedButtonProps) {
  const t = useTranslations('practice');
  const tCommon = useTranslations('common');
  const { isSaved, guestPromptOpen, setGuestPromptOpen, toggle, isPending } = useToggleSaved({
    questionId,
    initialSaved,
    onToggled,
  });

  const label = isSaved ? t('unsaveQuestion') : t('saveQuestion');

  return (
    <>
      <Button
        type="button"
        variant={isSaved ? 'soft' : 'outline'}
        size="sm"
        aria-pressed={isSaved}
        aria-label={label}
        loading={isPending}
        disabled={disabled}
        onClick={toggle}
        className={className}
      >
        <Star className={cn('size-4', isSaved && 'fill-current')} aria-hidden="true" />
        <span className="hidden sm:inline">{label}</span>
      </Button>

      <Dialog open={guestPromptOpen} onOpenChange={setGuestPromptOpen}>
        <DialogContent closeLabel={tCommon('close')}>
          <DialogHeader>
            <DialogTitle>{t('guestSaveTitle')}</DialogTitle>
            <DialogDescription>{t('guestSaveDescription')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGuestPromptOpen(false)}>
              {tCommon('close')}
            </Button>
            <Button asChild onClick={() => setGuestPromptOpen(false)}>
              <Link href={ROUTES.login}>{t('guestSaveAction')}</Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
