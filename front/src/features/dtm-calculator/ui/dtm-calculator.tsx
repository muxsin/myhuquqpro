'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { cn } from '@/shared/lib';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SelectField,
  TextField,
} from '@/shared/ui';
import {
  calcDtmScore,
  DTM_GRADE_SCORES,
  DTM_GRADES,
  DTM_MANDATORY_MAX,
  DTM_SECOND_SUBJECT_MAX,
  type DtmGrade,
} from '../model/calc-dtm-score';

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
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-end">
          <SelectField
            label={t('gradeLabel')}
            helperText={t('gradeHelper')}
            value={grade}
            options={gradeOptions}
            onValueChange={handleGradeChange}
          />

          <TextField
            type="number"
            inputMode="decimal"
            min={0}
            max={DTM_SECOND_SUBJECT_MAX}
            step="0.1"
            label={t('secondSubjectLabel')}
            helperText={t('secondSubjectHelper')}
            value={secondInput}
            onChange={(event) => setSecondInput(event.target.value)}
          />

          <TextField
            type="number"
            inputMode="decimal"
            min={0}
            max={DTM_MANDATORY_MAX}
            step="0.1"
            label={t('mandatoryLabel')}
            helperText={t('mandatoryHelper')}
            value={mandatoryInput}
            onChange={(event) => setMandatoryInput(event.target.value)}
          />
        </div>

        <div
          aria-live="polite"
          className="flex flex-col gap-1 rounded-xl border border-border bg-canvas p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-0.5">
            <p className="text-label-m text-muted-foreground">{t('totalLabel')}</p>
            <p className="text-body2-s text-muted-foreground tabular-nums">
              {t('breakdown', {
                cert: result.certScore,
                second: result.secondSubject.toFixed(1),
                mandatory: result.mandatorySubjects.toFixed(1),
              })}
            </p>
          </div>

          <p className="text-h2 text-primary tabular-nums">
            {result.formatted}{' '}
            <span className="text-body2-m text-muted-foreground">{t('maxScore')}</span>
          </p>
        </div>

        <p className="text-label-s text-muted-foreground">{t('disclaimer')}</p>
      </CardContent>
    </Card>
  );
}
