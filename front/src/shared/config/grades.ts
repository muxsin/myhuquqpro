export const DTM_GRADES = ['A+', 'A', 'B+', 'B', 'C+', 'C'] as const;
export type DtmGrade = (typeof DTM_GRADES)[number];

export const DTM_GRADE_SCORES: Readonly<Record<DtmGrade, number>> = {
  'A+': 93,
  A: 93,
  'B+': 79,
  B: 70,
  'C+': 60,
  C: 51,
};

export const GRADE_MIN_PERCENT: Readonly<Record<DtmGrade, number>> = {
  'A+': 90,
  A: 80,
  'B+': 70,
  B: 60,
  'C+': 50,
  C: 40,
};
