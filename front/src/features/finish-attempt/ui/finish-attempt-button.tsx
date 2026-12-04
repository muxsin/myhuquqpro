'use client';

import { useTranslations } from 'next-intl';
import type { AttemptView } from '@/entities/attempt';
import { Button, ConfirmDialog, type ButtonProps } from '@/shared/ui';
import { useFinishAttempt } from '../model/use-finish-attempt';

export type FinishAttemptButtonProps = Readonly<{
  attemptId: string;
  unansweredCount: number;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
  onFinished?: ((attempt: AttemptView) => void) | undefined;
  className?: string | undefined;
}>;

export function FinishAttemptButton({
  attemptId,
  unansweredCount,
  variant = 'default',
  size = 'default',
  onFinished,
  className,
}: FinishAttemptButtonProps) {
  const t = useTranslations('practice');
  const { finish, isPending } = useFinishAttempt({ attemptId, onFinished });

  const description =
    unansweredCount > 0
      ? t('finishWithUnanswered', { count: unansweredCount })
      : t('finishAllAnswered');

  return (
    <ConfirmDialog
      variant="default"
      title={t('finishTitle')}
      description={description}
      confirmLabel={t('finishConfirm')}
      cancelLabel={t('finishCancel')}
      loading={isPending}
      onConfirm={async () => {
        await finish();
      }}
      trigger={
        <Button type="button" variant={variant} size={size} className={className}>
          {t('finishButton')}
        </Button>
      }
    />
  );
}
