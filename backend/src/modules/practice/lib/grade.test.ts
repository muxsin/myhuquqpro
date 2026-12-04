import { describe, expect, it } from 'vitest';
import { computeGrade, computePercent } from './grade.js';

describe('computePercent', () => {
  it('returns 0 when total is 0 or negative', () => {
    expect(computePercent(0, 0)).toBe(0);
    expect(computePercent(5, 0)).toBe(0);
    expect(computePercent(5, -10)).toBe(0);
  });

  it('rounds (correct / total) * 100 to the nearest integer', () => {
    expect(computePercent(20, 25)).toBe(80);
    expect(computePercent(25, 25)).toBe(100);
    expect(computePercent(0, 25)).toBe(0);
    expect(computePercent(1, 3)).toBe(33);
    expect(computePercent(2, 3)).toBe(67);
    expect(computePercent(1, 2)).toBe(50);
  });
});

describe('computeGrade', () => {
  it('maps exact boundary percentages to grades', () => {
    expect(computeGrade(100)).toBe('A+');
    expect(computeGrade(90)).toBe('A+');
    expect(computeGrade(89)).toBe('A');
    expect(computeGrade(80)).toBe('A');
    expect(computeGrade(79)).toBe('B+');
    expect(computeGrade(70)).toBe('B+');
    expect(computeGrade(69)).toBe('B');
    expect(computeGrade(60)).toBe('B');
    expect(computeGrade(59)).toBe('C+');
    expect(computeGrade(50)).toBe('C+');
    expect(computeGrade(49)).toBe('C');
    expect(computeGrade(40)).toBe('C');
    expect(computeGrade(39)).toBe('not_ready');
    expect(computeGrade(0)).toBe('not_ready');
  });
});
