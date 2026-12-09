import type {
  AttemptPolicy,
  AttemptPolicyContext,
  SelectedAttemptItem,
} from '../../core/attempts/policy.js';
import { loadCachedQuestionPool } from '../../core/attempts/question-pool.js';
import type { QuestionPoolCacheDeps } from '../../core/attempts/question-pool.js';
import { selectUnseenFirst } from '../../core/attempts/select-questions.js';
import { shuffleOptionOrder } from '../../core/attempts/shuffle.js';
import type { AuthUser } from '../../core/auth/active-user.js';
import {
  COURSE_S2_PASS_PERCENT,
  COURSE_S2_QUESTION_COUNT,
  COURSE_S3_MINUTES,
  COURSE_S3_PASS_PERCENT,
  COURSE_S3_QUESTION_COUNT,
} from '../../core/config/constants.js';
import type { CourseProgress } from '../../core/db/schema/activity.js';
import { AppError } from '../../core/http/app-error.js';
import { issueCourseCertificateInTx } from './certificates.service.js';
import type { IssueCertificateDeps } from './certificates.service.js';
import {
  findCourseProgressByUserAndTopic,
  findCourseQuestionPool,
  findSeenQuestionIdsInCoursePool,
  findTopicById,
  upsertStage2Progress,
  upsertStage3Progress,
} from './course.repository.js';

export type CoursePolicyDeps = IssueCertificateDeps & QuestionPoolCacheDeps;

async function assertCourseTopicAndProgress(ctx: AttemptPolicyContext): Promise<{
  user: AuthUser;
  topicId: string;
  progress: CourseProgress | undefined;
}> {
  if (!ctx.user) {
    throw new AppError('UNAUTHORIZED', 'Authentication required for course stages');
  }
  if (!ctx.input.topicId) {
    throw new AppError('VALIDATION_ERROR', 'topicId is required for course stage');
  }
  const topic = await findTopicById(ctx.tx, ctx.input.topicId);
  if (!topic) {
    throw new AppError('NOT_FOUND', 'Topic not found');
  }
  const progress = await findCourseProgressByUserAndTopic(ctx.tx, ctx.user.id, topic.id);
  return { user: ctx.user, topicId: topic.id, progress };
}

async function selectCourseQuestions(
  ctx: AttemptPolicyContext,
  count: number,
  deps: QuestionPoolCacheDeps,
): Promise<SelectedAttemptItem[]> {
  const topicId = ctx.input.topicId;
  if (!topicId) {
    throw new AppError('VALIDATION_ERROR', 'topicId is required for course stage');
  }

  const pool = await loadCachedQuestionPool({
    deps,
    topicId,
    bank: 'practice_cert_y1',
    loadFromDb: () => findCourseQuestionPool(ctx.tx, topicId),
  });
  if (pool.length === 0) {
    throw new AppError('NOT_FOUND', 'No active course questions found for this topic');
  }

  const poolIds = pool.map((q) => q.id);
  const seenIds = ctx.user
    ? await findSeenQuestionIdsInCoursePool(ctx.tx, ctx.user.id, poolIds)
    : [];
  const typeById = new Map(pool.map((q) => [q.id, q.type]));
  const pickedIds = selectUnseenFirst(poolIds, seenIds, count);

  return pickedIds.map((questionId) => ({
    questionId,
    optionOrder: typeById.get(questionId) === 'mcq' ? shuffleOptionOrder() : null,
  }));
}

export function createCourseS2Policy(deps: QuestionPoolCacheDeps = {}): AttemptPolicy {
  return {
    kind: 'course_s2',
    mode: 'practice',
    async gate(ctx) {
      const { progress } = await assertCourseTopicAndProgress(ctx);
      if (!progress?.readAt) {
        throw new AppError('STAGE_LOCKED', 'Complete the lecture before starting stage 2');
      }
    },
    durationSeconds() {
      return null;
    },
    select(ctx) {
      return selectCourseQuestions(ctx, COURSE_S2_QUESTION_COUNT, deps);
    },
    async onFinish(tx, ctx) {
      if (!ctx.userId || !ctx.topicId) return undefined;
      const passedAt = ctx.percent >= COURSE_S2_PASS_PERCENT ? ctx.finishedAt : null;
      await upsertStage2Progress(tx, ctx.userId, ctx.topicId, ctx.percent, passedAt);
      return undefined;
    },
  };
}

export function createCourseS3Policy(deps: CoursePolicyDeps = {}): AttemptPolicy {
  return {
    kind: 'course_s3',
    mode: 'exam',
    async gate(ctx) {
      const { user, progress } = await assertCourseTopicAndProgress(ctx);
      if ((progress?.s2Best ?? -1) < COURSE_S2_PASS_PERCENT) {
        throw new AppError(
          'STAGE_LOCKED',
          'Pass stage 2 with at least 80% before starting stage 3',
        );
      }
      if (user.name.trim().length === 0) {
        throw new AppError(
          'PROFILE_NAME_REQUIRED',
          'Profile name is required before starting stage 3',
        );
      }
    },
    durationSeconds() {
      return COURSE_S3_MINUTES * 60;
    },
    select(ctx) {
      return selectCourseQuestions(ctx, COURSE_S3_QUESTION_COUNT, deps);
    },
    async onFinish(tx, ctx) {
      if (!ctx.userId || !ctx.topicId) return undefined;
      const passed = ctx.percent >= COURSE_S3_PASS_PERCENT;
      const passedAt = passed ? ctx.finishedAt : null;
      await upsertStage3Progress(tx, ctx.userId, ctx.topicId, ctx.percent, passedAt);
      if (!passed) return undefined;

      const certificate = await issueCourseCertificateInTx(
        tx,
        {
          userId: ctx.userId,
          topicId: ctx.topicId,
          attemptId: ctx.attemptId,
          percent: ctx.percent,
          issuedAt: ctx.finishedAt,
        },
        deps,
      );
      return { certificateCode: certificate.publicCode };
    },
  };
}
