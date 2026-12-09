'use client';

import { Lock, Play } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { TIMER_CHOICES, type TimerChoice } from '@/entities/attempt';
import { useSession } from '@/entities/session';
import { isPro } from '@/entities/user';
import { useStartAttempt } from '@/features/start-attempt';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import { Button, Card, CardContent, SelectField, Skeleton, type SelectOption } from '@/shared/ui';

const HomeExamProLock = dynamic(
  () => import('./home-exam-pro-lock').then((mod) => mod.HomeExamProLock),
  {
    ssr: false,
    loading: () => <Skeleton className="h-32 w-full rounded-card" />,
  },
);

export type HomeTestEntryProps = Readonly<{
  timerMinutes?: TimerChoice | undefined;
  onTimerChange?: ((value: TimerChoice) => void) | undefined;
  className?: string | undefined;
}>;

export function HomeTestEntry({ timerMinutes, onTimerChange, className }: HomeTestEntryProps) {
  const tHome = useTranslations('home');
  const tEntry = useTranslations('homeTestEntry');
  const tPractice = useTranslations('practice');

  const [internalTimer, setInternalTimer] = useState<TimerChoice>(30);
  const [showExamLock, setShowExamLock] = useState(false);
  const [proDialogOpen, setProDialogOpen] = useState(false);

  const activeTimer = timerMinutes ?? internalTimer;
  const { user } = useSession();
  const hasPro = isPro(user);

  const { start: startDemo, isPending: isDemoPending } = useStartAttempt({
    kind: 'demo',
    fixedTimerMinutes: activeTimer,
    includeTimer: true,
  });

  const timerOptions: readonly SelectOption[] = TIMER_CHOICES.map((minutes) => ({
    value: String(minutes),
    label: minutes === 0 ? tPractice('timerUnlimited') : tPractice('timerMinutes', { minutes }),
  }));

  const handleTimerChange = (value: string) => {
    const parsed = Number(value);
    if ((TIMER_CHOICES as readonly number[]).includes(parsed)) {
      const next = parsed as TimerChoice;
      setInternalTimer(next);
      onTimerChange?.(next);
    }
  };

  return (
    <Card className={cn('w-full', className)}>
      <CardContent className="space-y-6 p-6 md:p-8">
        <div className="space-y-2">
          <h1 className="text-h1 text-foreground">{tHome('title')}</h1>
          <p className="max-w-2xl text-body-s text-muted-foreground">{tHome('subtitle')}</p>
        </div>

        <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
          <SelectField
            name="timerMinutes"
            label={tPractice('timerLabel')}
            options={timerOptions}
            value={String(activeTimer)}
            onValueChange={handleTimerChange}
            disabled={isDemoPending}
            className="md:w-48"
          />

          <Button
            type="button"
            size="lg"
            loading={isDemoPending}
            onClick={startDemo}
            className="h-auto min-h-11 w-full whitespace-normal py-2 text-center sm:whitespace-nowrap md:w-auto"
          >
            <Play className="size-4" aria-hidden="true" />
            <span>{tEntry('demoButton')}</span>
          </Button>

          {hasPro ? (
            <Button
              asChild
              variant="accent"
              size="lg"
              className="h-auto min-h-11 w-full whitespace-normal py-2 text-center sm:whitespace-nowrap md:w-auto"
            >
              <Link href={ROUTES.exam}>{tEntry('examButton')}</Link>
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => {
                setShowExamLock(true);
                setProDialogOpen(true);
              }}
              className="h-auto min-h-11 w-full whitespace-normal py-2 text-center sm:whitespace-nowrap md:w-auto"
            >
              <Lock className="size-4 text-accent" aria-hidden="true" />
              <span>{tEntry('examButton')}</span>
            </Button>
          )}
        </div>

        {!hasPro && showExamLock ? (
          <HomeExamProLock
            open={proDialogOpen}
            onOpenChange={setProDialogOpen}
            onRedeemed={() => {
              setProDialogOpen(false);
              setShowExamLock(false);
            }}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}
