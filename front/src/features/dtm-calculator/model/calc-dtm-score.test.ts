import { describe, expect, it } from 'vitest';
import { DTM_GRADE_SCORES, DTM_GRADES } from '@/shared/config';
import {
  calcDtmScore,
  DTM_MANDATORY_MAX,
  DTM_SECOND_SUBJECT_MAX,
  DTM_TOTAL_MAX,
} from './calc-dtm-score';

describe('calcDtmScore', () => {
  it('computes exact totals for acceptance test cases', () => {
    expect(calcDtmScore({ grade: 'A+', secondSubject: 63, mandatorySubjects: 33 })).toEqual({
      certScore: 93,
      secondSubject: 63,
      mandatorySubjects: 33,
      total: 189,
      formatted: '189.0',
    });

    expect(calcDtmScore({ grade: 'B+', secondSubject: 40, mandatorySubjects: 20 })).toEqual({
      certScore: 79,
      secondSubject: 40,
      mandatorySubjects: 20,
      total: 139,
      formatted: '139.0',
    });

    expect(calcDtmScore({ grade: 'C', secondSubject: 70, mandatorySubjects: -5 })).toEqual({
      certScore: 51,
      secondSubject: 63,
      mandatorySubjects: 0,
      total: 114,
      formatted: '114.0',
    });

    expect(calcDtmScore({ grade: 'C', secondSubject: 12.34, mandatorySubjects: 0 })).toEqual({
      certScore: 51,
      secondSubject: 12.34,
      mandatorySubjects: 0,
      total: 63.3,
      formatted: '63.3',
    });
  });

  it('supports every national certificate grade', () => {
    for (const grade of DTM_GRADES) {
      const result = calcDtmScore({ grade, secondSubject: 0, mandatorySubjects: 0 });
      expect(result.certScore).toBe(DTM_GRADE_SCORES[grade]);
      expect(result.total).toBe(DTM_GRADE_SCORES[grade]);
    }
    expect(DTM_SECOND_SUBJECT_MAX).toBe(63);
    expect(DTM_MANDATORY_MAX).toBe(33);
    expect(DTM_TOTAL_MAX).toBe(189);
  });

  it('treats NaN, Infinity, and negative inputs as zero', () => {
    expect(calcDtmScore({ grade: 'A', secondSubject: Number.NaN, mandatorySubjects: -10 })).toEqual(
      {
        certScore: 93,
        secondSubject: 0,
        mandatorySubjects: 0,
        total: 93,
        formatted: '93.0',
      },
    );

    expect(
      calcDtmScore({
        grade: 'B',
        secondSubject: Number.POSITIVE_INFINITY,
        mandatorySubjects: Number.NEGATIVE_INFINITY,
      }),
    ).toEqual({
      certScore: 70,
      secondSubject: 0,
      mandatorySubjects: 0,
      total: 70,
      formatted: '70.0',
    });
  });
});
