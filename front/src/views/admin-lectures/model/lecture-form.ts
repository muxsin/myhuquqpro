import {
  ADMIN_LECTURE_BODY_MAX,
  ADMIN_LECTURE_HEADING_MAX,
  type AdminLecture,
  type AdminLectureInput,
} from '@/entities/admin-lecture';
import {
  emptyLocaleDraft,
  exceedsLocaleDraft,
  toI18nInput,
  toLocaleDraft,
  type LocaleDraft,
} from '@/shared/lib';

export type LectureDraft = {
  heading: LocaleDraft;
  body: LocaleDraft;
};

export type LectureFormErrors = Partial<Record<keyof LectureDraft, true>>;

export function emptyLectureDraft(): LectureDraft {
  return { heading: emptyLocaleDraft(), body: emptyLocaleDraft() };
}

export function lectureToDraft(lecture: AdminLecture): LectureDraft {
  return { heading: toLocaleDraft(lecture.heading), body: toLocaleDraft(lecture.body) };
}

export type LectureFormResult =
  { ok: true; value: AdminLectureInput } | { ok: false; errors: LectureFormErrors };

export function buildLectureInput(draft: LectureDraft): LectureFormResult {
  const errors: LectureFormErrors = {};
  if (
    draft.heading.uz.trim() === '' ||
    exceedsLocaleDraft(draft.heading, ADMIN_LECTURE_HEADING_MAX)
  ) {
    errors.heading = true;
  }
  if (draft.body.uz.trim() === '' || exceedsLocaleDraft(draft.body, ADMIN_LECTURE_BODY_MAX)) {
    errors.body = true;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { heading: toI18nInput(draft.heading), body: toI18nInput(draft.body) },
  };
}

export function moveId(ids: readonly string[], index: number, delta: -1 | 1): string[] {
  const target = index + delta;
  if (index < 0 || index >= ids.length || target < 0 || target >= ids.length) return [...ids];
  const next = [...ids];
  const [moved] = next.splice(index, 1);
  if (moved === undefined) return [...ids];
  next.splice(target, 0, moved);
  return next;
}
