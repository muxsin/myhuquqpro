'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { TIMER_CHOICES, type TimerChoice } from '@/entities/attempt';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui';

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
      <Select value={String(value)} onValueChange={handleChange}>
        <SelectTrigger aria-labelledby={labelId} className="w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TIMER_CHOICES.map((minutes) => (
            <SelectItem key={minutes} value={String(minutes)}>
              {minutes === 0 ? t('timerUnlimited') : t('timerMinutes', { minutes })}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
