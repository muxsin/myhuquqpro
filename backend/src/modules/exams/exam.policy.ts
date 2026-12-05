import type { AttemptPolicy } from '../../core/attempts/policy.js';
import { EXAM_MINUTES } from '../../core/config/constants.js';
import { createExamService } from './exam.service.js';
import type { ExamServiceDeps } from './exam.service.js';

export type ExamPolicyDeps = ExamServiceDeps;

export function createExamPolicy(deps: ExamPolicyDeps): AttemptPolicy {
  const examService = createExamService(deps);

  return {
    kind: 'exam',
    mode: 'exam',
    gate(ctx) {
      examService.assertCanStartExam(ctx.user, ctx.now);
    },
    durationSeconds() {
      return EXAM_MINUTES * 60;
    },
    async select(ctx) {
      return examService.selectExamItems({
        tx: ctx.tx,
        userId: ctx.user?.id ?? null,
      });
    },
  };
}
