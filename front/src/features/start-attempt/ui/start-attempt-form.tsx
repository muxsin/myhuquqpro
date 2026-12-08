'use client';

import { useTranslations } from 'next-intl';
import {
  TIMER_CHOICES,
  type AttemptKind,
  type AttemptSource,
  type AttemptView,
  type TimerChoice,
} from '@/entities/attempt';
import { cn } from '@/shared/lib';
import { Button, SelectField, type ButtonProps, type SelectOption } from '@/shared/ui';
import { useStartAttempt } from '../model/use-start-attempt';

export type StartAttemptFormProps = Readonly<{
  kind: AttemptKind;
  topicId?: string | undefined;
  source?: AttemptSource | undefined;
  retryOf?: string | undefined;
  defaultTimerMinutes?: TimerChoice | undefined;
  fixedTimerMinutes?: TimerChoice | undefined;
  showTimerSelect?: boolean | undefined;
  includeTimer?: boolean | undefined;
  buttonLabel?: string | undefined;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
  onStarted?: ((attempt: AttemptView) => void) | undefined;
  className?: string | undefined;
}>;

export function StartAttemptForm({
  kind,
  topicId,
  source,
  retryOf,
  defaultTimerMinutes = 30,
  fixedTimerMinutes,
  showTimerSelect = true,
  includeTimer,
  buttonLabel,
  variant = 'default',
  size = 'default',
  onStarted,
  className,
}: StartAttemptFormProps) {
  const t = useTranslations('practice');
  const resolvedIncludeTimer = includeTimer ?? showTimerSelect;
  const { timerMinutes, setTimerMinutes, start, isPending } = useStartAttempt({
    kind,
    topicId,
    source,
    retryOf,
    defaultTimerMinutes,
    fixedTimerMinutes,
    includeTimer: resolvedIncludeTimer,
    onStarted,
  });

  const timerOptions: readonly SelectOption[] = TIMER_CHOICES.map((minutes) => ({
    value: String(minutes),
    label: minutes === 0 ? t('timerUnlimited') : t('timerMinutes', { minutes }),
  }));

  return (
    <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-end', className)}>
      {showTimerSelect ? (
        <SelectField
          name="timerMinutes"
          label={t('timerLabel')}
          options={timerOptions}
          value={String(timerMinutes)}
          onValueChange={setTimerMinutes}
          disabled={isPending}
          className="sm:w-48"
        />
      ) : null}
      <Button
        type="button"
        variant={variant}
        size={size}
        loading={isPending}
        onClick={start}
        className={cn(showTimerSelect && 'w-full sm:w-auto')}
      >
        {buttonLabel ?? t('startButton')}
      </Button>
    </div>
  );
}
