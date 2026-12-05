export const EXAM_SECTIONS = ['y1', 'y2', 'open'] as const;
export type ExamSection = (typeof EXAM_SECTIONS)[number];

export function isExamSection(value: string | null | undefined): value is ExamSection {
  return value === 'y1' || value === 'y2' || value === 'open';
}

export function parseExamSection(value: string | null | undefined): ExamSection | null {
  return isExamSection(value) ? value : null;
}
