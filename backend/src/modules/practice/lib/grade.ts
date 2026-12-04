export const GRADES = ['A+', 'A', 'B+', 'B', 'C+', 'C', 'not_ready'] as const;
export type Grade = (typeof GRADES)[number];

export function computePercent(correct: number, total: number): number {
  if (total <= 0) return 0;
  const clampedCorrect = Math.max(0, Math.min(correct, total));
  return Math.round((clampedCorrect / total) * 100);
}

export function computeGrade(percent: number): Grade {
  if (percent >= 90) return 'A+';
  if (percent >= 80) return 'A';
  if (percent >= 70) return 'B+';
  if (percent >= 60) return 'B';
  if (percent >= 50) return 'C+';
  if (percent >= 40) return 'C';
  return 'not_ready';
}
