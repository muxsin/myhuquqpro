import type { SessionUser } from '@/entities/session';
import { DTM_GRADES, GRADE_MIN_PERCENT, type DtmGrade } from '@/shared/config';

export type LevelState =
  | Readonly<{ kind: 'new' }>
  | Readonly<{ kind: 'notReady'; gap: number }>
  | Readonly<{ kind: 'next'; grade: DtmGrade; nextGrade: DtmGrade; gap: number }>
  | Readonly<{ kind: 'top'; grade: DtmGrade }>;

export function getLevelState(user: SessionUser | null): LevelState {
  const level = user?.level;
  if (!level) {
    return { kind: 'new' };
  }

  const { percent, grade } = level;
  if (grade === 'not_ready') {
    return { kind: 'notReady', gap: Math.max(1, Math.ceil(GRADE_MIN_PERCENT.C - percent)) };
  }

  const nextGrade = [...DTM_GRADES].reverse().find((item) => GRADE_MIN_PERCENT[item] > percent);
  if (!nextGrade) {
    return { kind: 'top', grade };
  }

  return {
    kind: 'next',
    grade,
    nextGrade,
    gap: Math.ceil(GRADE_MIN_PERCENT[nextGrade] - percent),
  };
}
