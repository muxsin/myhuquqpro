import { DTM_GRADE_SCORES, type DtmGrade } from '@/shared/config';

export const DTM_SECOND_SUBJECT_MAX = 63;
export const DTM_MANDATORY_MAX = 33;
export const DTM_TOTAL_MAX = 189;

export type CalcDtmScoreInput = Readonly<{
  grade: DtmGrade;
  secondSubject: number;
  mandatorySubjects: number;
}>;

export type DtmScoreResult = Readonly<{
  certScore: number;
  secondSubject: number;
  mandatorySubjects: number;
  total: number;
  formatted: string;
}>;

function clampScore(value: number, max: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(max, Math.max(0, value));
}

export function calcDtmScore({
  grade,
  secondSubject,
  mandatorySubjects,
}: CalcDtmScoreInput): DtmScoreResult {
  const certScore = DTM_GRADE_SCORES[grade];
  const clampedSecond = clampScore(secondSubject, DTM_SECOND_SUBJECT_MAX);
  const clampedMandatory = clampScore(mandatorySubjects, DTM_MANDATORY_MAX);
  const total = Math.round((certScore + clampedSecond + clampedMandatory) * 10) / 10;

  return {
    certScore,
    secondSubject: clampedSecond,
    mandatorySubjects: clampedMandatory,
    total,
    formatted: total.toFixed(1),
  };
}
