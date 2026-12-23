'use client';

import { useTranslations } from 'next-intl';
import { DTM_GRADE_SCORES, type DtmGrade } from '@/shared/config';
import { cn } from '@/shared/lib';
import { Badge } from '@/shared/ui';

const SCALE_ROWS: readonly (readonly DtmGrade[])[] = [['A+', 'A'], ['B+'], ['B'], ['C+'], ['C']];

export type GradeScaleProps = Readonly<{
  currentGrade?: DtmGrade | undefined;
}>;

export function GradeScale({ currentGrade }: GradeScaleProps) {
  const t = useTranslations('homeTestEntry');

  return (
    <div className="rounded-xl border border-border bg-canvas p-2">
      <table className="w-full border-collapse">
        <thead>
          <tr className="text-label-m text-muted-foreground">
            <th scope="col" className="px-4 py-2 text-left font-semibold">
              {t('gradeHeader')}
            </th>
            <th scope="col" className="px-4 py-2 text-right font-semibold">
              {t('pointsHeader')}
            </th>
          </tr>
        </thead>
        <tbody>
          {SCALE_ROWS.map((grades) => {
            const current = currentGrade !== undefined && grades.includes(currentGrade);
            return (
              <tr
                key={grades[0]}
                aria-current={current ? 'true' : undefined}
                className={cn('border-t border-border', current && 'bg-primary-soft')}
              >
                <th scope="row" className="h-12 px-4 text-left">
                  <span className="flex items-center gap-3">
                    <span className="text-subtitle-m text-foreground">{grades.join(' / ')}</span>
                    {current ? (
                      <Badge variant="solid" size="sm">
                        {t('yourGrade')}
                      </Badge>
                    ) : null}
                  </span>
                </th>
                <td className="px-4 text-right text-subtitle-m text-foreground tabular-nums">
                  {DTM_GRADE_SCORES[grades[0] as DtmGrade]}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
