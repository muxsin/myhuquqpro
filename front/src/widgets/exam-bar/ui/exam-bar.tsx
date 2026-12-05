'use client';

import { LayoutGrid } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { AttemptItemView, AttemptView } from '@/entities/attempt';
import { FinishAttemptButton } from '@/features/finish-attempt';
import { cn } from '@/shared/lib';
import {
  Button,
  Card,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/shared/ui';
import { ExamTimer } from './exam-timer';
import { QuestionMap } from './question-map';

export type ExamBarProps = Readonly<{
  attemptId: string;
  items: readonly AttemptItemView[];
  currentPosition: number;
  serverNow: string;
  deadlineAt: string | null;
  onSelectPosition: (position: number) => void;
  onTimeUp?: (() => void | boolean | Promise<void | boolean>) | undefined;
  onFinished?: ((attempt: AttemptView) => void) | undefined;
  className?: string | undefined;
}>;

export function ExamBar({
  attemptId,
  items,
  currentPosition,
  serverNow,
  deadlineAt,
  onSelectPosition,
  onTimeUp,
  onFinished,
  className,
}: ExamBarProps) {
  const t = useTranslations('practice');
  const tCommon = useTranslations('common');
  const [mapOpen, setMapOpen] = useState(false);

  const answeredCount = items.filter((item) => item.answer !== null).length;
  const totalCount = items.length;
  const unansweredCount = totalCount - answeredCount;

  return (
    <Card className={cn('sticky top-3 z-30 flex flex-col gap-3 p-3 md:p-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <ExamTimer serverNow={serverNow} deadlineAt={deadlineAt} onTimeUp={onTimeUp} />

          <span
            aria-label={t('answeredProgressLabel', { answered: answeredCount, total: totalCount })}
            className="text-body2-m text-muted-foreground tabular-nums"
          >
            {answeredCount} / {totalCount}
          </span>

          <Sheet open={mapOpen} onOpenChange={setMapOpen}>
            <SheetTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="md:hidden">
                <LayoutGrid className="size-4" aria-hidden="true" />
                <span>{t('questionMapLabel')}</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="bottom" closeLabel={tCommon('close')}>
              <SheetHeader>
                <SheetTitle>{t('questionMapLabel')}</SheetTitle>
              </SheetHeader>
              <div className="max-h-[60vh] overflow-y-auto pt-2">
                <QuestionMap
                  items={items}
                  currentPosition={currentPosition}
                  onSelectPosition={(pos) => {
                    onSelectPosition(pos);
                    setMapOpen(false);
                  }}
                />
              </div>
            </SheetContent>
          </Sheet>
        </div>

        <FinishAttemptButton
          attemptId={attemptId}
          unansweredCount={unansweredCount}
          size="sm"
          onFinished={onFinished}
        />
      </div>

      <div className="hidden md:block">
        <QuestionMap
          items={items}
          currentPosition={currentPosition}
          onSelectPosition={onSelectPosition}
        />
      </div>
    </Card>
  );
}
