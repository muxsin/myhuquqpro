'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { TIMER_CHOICES, type TimerChoice } from '@/entities/attempt';
import { DeferredSelect } from '@/shared/ui';

export type TopicTimerSelectProps = Readonly<{
  value: TimerChoice;
  onChange: (value: TimerChoice) => void;
}>;

export function TopicTimerSelect({ value, onChange }: TopicTimerSelectProps) {
  const t = useTranslations('practice');
  const labelId = useId();

  const handleChange = (raw: string) => {
    const next = TIMER_CHOICES.find((choice) => String(choice) === raw);
    if (next !== undefined) {
      onChange(next);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <span id={labelId} className="text-label-m text-muted-foreground">
        {t('timerLabel')}
      </span>
      <DeferredSelect
        value={String(value)}
        onValueChange={handleChange}
        aria-labelledby={labelId}
        className="w-36"
        options={TIMER_CHOICES.map((minutes) => ({
          value: String(minutes),
          label: minutes === 0 ? t('timerUnlimited') : t('timerMinutes', { minutes }),
        }))}
      />
    </div>
  );
}
