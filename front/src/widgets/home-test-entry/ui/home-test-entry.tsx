'use client';

import { Lock } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useSession } from '@/entities/session';
import { isPro } from '@/entities/user';
import { useStartAttempt } from '@/features/start-attempt';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import { Button, Card } from '@/shared/ui';
import { getLevelState } from '../model/level-state';
import { GradeScale } from './grade-scale';
import { HeroSizer } from './hero-sizer';
import { LevelCopy } from './level-copy';

const HomeExamProLock = dynamic(
  () => import('./home-exam-pro-lock').then((mod) => mod.HomeExamProLock),
  { ssr: false },
);

const BUTTON_CLASS =
  'h-auto min-h-11.5 w-full py-2 text-center whitespace-normal sm:w-auto sm:whitespace-nowrap';

export type HomeTestEntryProps = Readonly<{
  className?: string | undefined;
}>;

export function HomeTestEntry({ className }: HomeTestEntryProps) {
  const t = useTranslations('homeTestEntry');
  const [showExamLock, setShowExamLock] = useState(false);
  const [proDialogOpen, setProDialogOpen] = useState(false);
  const { user } = useSession();
  const hasPro = isPro(user);
  const level = getLevelState(user);

  const { start: startDemo, isPending: isDemoPending } = useStartAttempt({
    kind: 'demo',
    fixedTimerMinutes: 30,
  });

  const newCopy = { title: t('title'), text: t('subtitle') };
  const copy =
    level.kind === 'new'
      ? newCopy
      : level.kind === 'notReady'
        ? { title: t('title'), text: t('notReadyText', { percent: level.gap }) }
        : {
            title: t('bestGradeTitle', { grade: level.grade }),
            text:
              level.kind === 'top'
                ? t('topGradeText')
                : t('nextGradeText', { grade: level.nextGrade, percent: level.gap }),
          };
  const examFirst = level.kind === 'top';

  const demoButton = (
    <Button
      type="button"
      size="lg"
      variant={examFirst ? 'outline' : 'default'}
      loading={isDemoPending}
      onClick={startDemo}
      className={BUTTON_CLASS}
    >
      {level.kind === 'new' ? t('checkButton') : t('recheckButton')}
    </Button>
  );

  const examVariant = examFirst ? 'default' : 'outline';
  const examButton = hasPro ? (
    <Button asChild size="lg" variant={examVariant} className={BUTTON_CLASS}>
      <Link href={ROUTES.exam}>{t('examButton')}</Link>
    </Button>
  ) : (
    <Button
      type="button"
      size="lg"
      variant={examVariant}
      onClick={() => {
        setShowExamLock(true);
        setProDialogOpen(true);
      }}
      className={BUTTON_CLASS}
    >
      <Lock className="size-4" aria-hidden="true" />
      <span>{t('examButton')}</span>
    </Button>
  );

  return (
    <Card className={cn('w-full', className)}>
      <div className="grid grid-cols-1 gap-8 p-6 md:p-8 lg:grid-cols-12 lg:items-center lg:gap-12 lg:p-10">
        <div className="relative grid min-w-0 grid-cols-1 lg:col-span-7">
          {level.kind === 'new' ? null : <HeroSizer {...newCopy} />}

          <div className="col-start-1 row-start-1 min-w-0 space-y-6">
            <LevelCopy {...copy} />

            <div className="space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                {examFirst ? (
                  <>
                    {examButton}
                    {demoButton}
                  </>
                ) : (
                  <>
                    {demoButton}
                    {examButton}
                  </>
                )}
              </div>
              {level.kind === 'new' ? (
                <p className={cn('text-body2-s text-muted-foreground', user && 'invisible')}>
                  {t('guestNote')}
                </p>
              ) : (
                <p className="text-body2-s">
                  <Link
                    href={ROUTES.profileMistakes}
                    className="rounded-sm text-primary underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {t('mistakesLink')}
                  </Link>
                </p>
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
          </div>
        </div>

        <div className="lg:col-span-5">
          <GradeScale currentGrade={'grade' in level ? level.grade : undefined} />
        </div>
      </div>
    </Card>
  );
}
