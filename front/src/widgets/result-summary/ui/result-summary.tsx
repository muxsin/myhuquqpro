'use client';

import { useLocale, useTranslations } from 'next-intl';
import { TIMER_CHOICES, type AttemptView, type TimerChoice } from '@/entities/attempt';
import { CoinBalance } from '@/entities/user';
import { StartAttemptForm } from '@/features/start-attempt';
import { cn, formatThinSpace, pickI18nText } from '@/shared/lib';
import { Badge, Card, CardContent, CardHeader, CardTitle, Progress } from '@/shared/ui';

const RING_RADIUS = 48;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export type ResultSummaryProps = Readonly<{
  attempt: AttemptView;
  className?: string | undefined;
}>;

export function ResultSummary({ attempt, className }: ResultSummaryProps) {
  const locale = useLocale();
  const t = useTranslations('practice');

  const percent = attempt.percent ?? 0;
  const dashOffset = RING_CIRCUMFERENCE * (1 - Math.min(100, Math.max(0, percent)) / 100);
  const ringStrokeClass =
    percent >= 70 ? 'stroke-accent' : percent >= 50 ? 'stroke-warning' : 'stroke-destructive';

  const gradeLabel =
    attempt.grade === 'not_ready' || !attempt.grade ? t('gradeNotReady') : attempt.grade;
  const gradeVariant = percent >= 70 ? 'success' : percent >= 50 ? 'warning' : 'destructive';

  return (
    <Card className={cn('w-full', className)}>
      <CardHeader className="border-b border-border pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle as="h1">
            {attempt.kind === 'exam' ? t('examResultTitle') : t('scoreLabel')}
          </CardTitle>
          <Badge variant={gradeVariant}>
            {attempt.kind === 'demo' ? t('estimatedGradeLabel') : t('gradeLabel')}: {gradeLabel}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-6 pt-6">
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-between">
          <div className="flex items-center gap-5">
            <div className="relative size-28 shrink-0">
              <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r={RING_RADIUS}
                  fill="none"
                  strokeWidth="10"
                  className="stroke-secondary"
                />
                <circle
                  cx="60"
                  cy="60"
                  r={RING_RADIUS}
                  fill="none"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={dashOffset}
                  className={cn('transition-all duration-300', ringStrokeClass)}
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-h3 text-foreground tabular-nums">
                {percent}%
              </span>
            </div>

            <div className="space-y-1.5">
              <p className="text-h2 text-foreground tabular-nums">
                {attempt.correctCount} / {attempt.questionCount}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <CoinBalance
                  coins={attempt.coinsAwarded}
                  label={`${t('coinsEarnedLabel')}: ${formatThinSpace(attempt.coinsAwarded)}`}
                  variant="soft"
                  size="sm"
                />
                <Badge variant="info" size="sm" className="tabular-nums">
                  +{formatThinSpace(attempt.xpAwarded)} {t('xpEarnedLabel')}
                </Badge>
              </div>
            </div>
          </div>

          {attempt.kind !== 'duel' ? (
            <StartAttemptForm
              kind={attempt.kind}
              retryOf={attempt.id}
              topicId={attempt.topicId ?? undefined}
              source={attempt.source ?? undefined}
              includeTimer={false}
              fixedTimerMinutes={
                attempt.kind !== 'exam' &&
                attempt.kind !== 'course_s2' &&
                attempt.kind !== 'course_s3' &&
                attempt.kind !== 'legal_en' &&
                attempt.timerMinutes !== null &&
                (TIMER_CHOICES as readonly number[]).includes(attempt.timerMinutes)
                  ? (attempt.timerMinutes as TimerChoice)
                  : undefined
              }
              showTimerSelect={false}
              buttonLabel={t('retryButton')}
            />
          ) : null}
        </div>

        {attempt.topicBreakdown && attempt.topicBreakdown.length > 0 ? (
          <div className="space-y-3 border-t border-border pt-4">
            <h3 className="text-subtitle-m text-foreground">{t('topicBreakdownTitle')}</h3>
            <div className="space-y-3">
              {attempt.topicBreakdown.map((item, idx) => {
                const topicLabel = item.topicName
                  ? pickI18nText(item.topicName, locale)
                  : t('scoreLabel');
                const tone =
                  item.percent >= 70 ? 'success' : item.percent >= 50 ? 'warning' : 'destructive';

                return (
                  <div key={item.topicId ?? `topic-${idx}`} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-body2-s">
                      <span className="truncate text-foreground">{topicLabel}</span>
                      <span className="shrink-0 text-muted-foreground tabular-nums">
                        {item.correctCount} / {item.totalCount} ({item.percent}%)
                      </span>
                    </div>
                    <Progress value={item.percent} tone={tone} aria-label={topicLabel} />
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
