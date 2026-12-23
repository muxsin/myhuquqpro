import { describe, expect, it } from 'vitest';
import type { SessionUser } from '@/entities/session';
import { getLevelState } from './level-state';

function withResult(percent: number, grade: string) {
  return { level: { percent, grade } } as SessionUser;
}

describe('getLevelState', () => {
  it('treats guests and users without a level as new', () => {
    expect(getLevelState(null)).toEqual({ kind: 'new' });
    expect(getLevelState({ level: null, bestPercent: 100 } as SessionUser)).toEqual({
      kind: 'new',
    });
    expect(getLevelState({ bestPercent: 100 } as SessionUser)).toEqual({ kind: 'new' });
  });

  it('says how much is missing for C when not ready', () => {
    expect(getLevelState(withResult(31, 'not_ready'))).toEqual({ kind: 'notReady', gap: 9 });
  });

  it.each([
    [40, 'C', 'C+', 10],
    [50, 'C+', 'B', 10],
    [64, 'B', 'B+', 6],
    [79, 'B+', 'A', 1],
    [80, 'A', 'A+', 10],
  ])('at %i percent points from %s to %s', (percent, grade, nextGrade, gap) => {
    expect(getLevelState(withResult(percent, grade))).toEqual({
      kind: 'next',
      grade,
      nextGrade,
      gap,
    });
  });

  it('reports the top grade from 90 percent', () => {
    expect(getLevelState(withResult(90, 'A+'))).toEqual({ kind: 'top', grade: 'A+' });
  });
});
