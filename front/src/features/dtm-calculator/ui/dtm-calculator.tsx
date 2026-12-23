'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { DTM_GRADE_SCORES, DTM_GRADES, type DtmGrade } from '@/shared/config';
import { cn } from '@/shared/lib';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DeferredSelect,
  Input,
} from '@/shared/ui';
import { calcDtmScore, DTM_MANDATORY_MAX, DTM_SECOND_SUBJECT_MAX } from '../model/calc-dtm-score';

export type DtmCalculatorProps = Readonly<{
  className?: string | undefined;
}>;

function parseInputScore(raw: string): number {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) {
    return 0;
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? value : 0;
}

export function DtmCalculator({ className }: DtmCalculatorProps) {
  const t = useTranslations('dtmCalculator');
  const gradeId = useId();
  const secondId = useId();
  const mandatoryId = useId();
  const [grade, setGrade] = useState<DtmGrade>('A+');
  const [secondInput, setSecondInput] = useState('');
  const [mandatoryInput, setMandatoryInput] = useState('');

  const result = calcDtmScore({
    grade,
    secondSubject: parseInputScore(secondInput),
    mandatorySubjects: parseInputScore(mandatoryInput),
  });

  const gradeOptions = DTM_GRADES.map((item) => ({
    value: item,
    label: `${item} (${DTM_GRADE_SCORES[item]})`,
  }));

  const handleGradeChange = (value: string) => {
    if ((DTM_GRADES as readonly string[]).includes(value)) {
      setGrade(value as DtmGrade);
    }
  };

  return (
    <Card className={cn('w-full', className)}>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-4">
          <div className="w-full">
            <label
              id={`${gradeId}-label`}
              htmlFor={gradeId}
              className="mb-1.5 block text-label-m text-foreground"
            >
              {t('gradeLabel')}
            </label>
            <DeferredSelect
              id={gradeId}
              aria-labelledby={`${gradeId}-label`}
              aria-describedby={`${gradeId}-helper`}
              className="h-12"
              value={grade}
              options={gradeOptions}
              onValueChange={handleGradeChange}
            />
            <p id={`${gradeId}-helper`} className="mt-1.5 text-label-s text-muted-foreground">
              {t('gradeHelper')}
            </p>
          </div>

          <div className="w-full">
            <label htmlFor={secondId} className="mb-1.5 block text-label-m text-foreground">
              {t('secondSubjectLabel')}
            </label>
            <Input
              id={secondId}
              type="number"
              inputMode="decimal"
              min={0}
              max={DTM_SECOND_SUBJECT_MAX}
              step="0.1"
              placeholder="0"
              aria-describedby={`${secondId}-helper`}
              className="h-12 tabular-nums"
              value={secondInput}
              onChange={(event) => setSecondInput(event.target.value)}
            />
            <p id={`${secondId}-helper`} className="mt-1.5 text-label-s text-muted-foreground">
              {t('secondSubjectHelper')}
            </p>
          </div>

          <div className="w-full">
            <label htmlFor={mandatoryId} className="mb-1.5 block text-label-m text-foreground">
              {t('mandatoryLabel')}
            </label>
            <Input
              id={mandatoryId}
              type="number"
              inputMode="decimal"
              min={0}
              max={DTM_MANDATORY_MAX}
              step="0.1"
              placeholder="0"
              aria-describedby={`${mandatoryId}-helper`}
              className="h-12 tabular-nums"
              value={mandatoryInput}
              onChange={(event) => setMandatoryInput(event.target.value)}
            />
            <p id={`${mandatoryId}-helper`} className="mt-1.5 text-label-s text-muted-foreground">
              {t('mandatoryHelper')}
            </p>
          </div>
        </div>

        <div
          aria-live="polite"
          className="flex flex-col gap-2 rounded-xl border border-border bg-canvas p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0 space-y-0.5">
            <p className="text-label-m text-muted-foreground">{t('totalLabel')}</p>
            <p className="text-body2-s text-muted-foreground tabular-nums">
              {t('breakdown', {
                cert: result.certScore,
                second: result.secondSubject.toFixed(1),
                mandatory: result.mandatorySubjects.toFixed(1),
              })}
            </p>
          </div>

          <p className="shrink-0 whitespace-nowrap text-h2 text-primary tabular-nums">
            {result.formatted}{' '}
            <span className="text-body2-m text-muted-foreground">{t('maxScore')}</span>
          </p>
        </div>

        <p className="text-label-s text-muted-foreground">{t('disclaimer')}</p>
      </CardContent>
    </Card>
  );
}
