import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import type { AttemptPolicy } from '../../../core/attempts/policy.js';
import { NOTEBOOK_SIZE } from '../../../core/config/constants.js';
import { attemptItems, userQuestionState } from '../../../core/db/schema/activity.js';
import { questions } from '../../../core/db/schema/content.js';
import { AppError } from '../../../core/http/app-error.js';
import { buildSelectedItems } from './select-helpers.js';

export function createNotebookPolicy(): AttemptPolicy {
  return {
    kind: 'notebook',
    mode: 'practice',
    gate(ctx) {
      if (!ctx.user) {
        throw new AppError('UNAUTHORIZED', 'Authentication required for notebook practice');
      }
      if (ctx.input.source !== 'wrong' && ctx.input.source !== 'saved') {
        throw new AppError('VALIDATION_ERROR', 'Notebook source must be wrong or saved');
      }
    },
    durationSeconds() {
      return null;
    },
    async select(ctx) {
      if (!ctx.user) {
        throw new AppError('UNAUTHORIZED', 'Authentication required for notebook practice');
      }
      const sourceCondition =
        ctx.input.source === 'wrong'
          ? isNotNull(userQuestionState.wrongAt)
          : isNotNull(userQuestionState.savedAt);

      const pool = await ctx.tx
        .select({ id: questions.id, type: questions.type })
        .from(userQuestionState)
        .innerJoin(questions, eq(userQuestionState.questionId, questions.id))
        .where(
          and(
            eq(userQuestionState.userId, ctx.user.id),
            sourceCondition,
            eq(questions.isActive, true),
            isNull(questions.deletedAt),
          ),
        );

      if (pool.length === 0) {
        throw new AppError('VALIDATION_ERROR', 'No active questions in this notebook tab');
      }

      return buildSelectedItems(pool, [], NOTEBOOK_SIZE);
    },
    async onFinish(tx, ctx) {
      if (ctx.source !== 'wrong' || !ctx.userId) return undefined;

      const correctRows = await tx
        .select({ questionId: attemptItems.questionId })
        .from(attemptItems)
        .where(and(eq(attemptItems.attemptId, ctx.attemptId), eq(attemptItems.isCorrect, true)));

      const questionIds = [...new Set(correctRows.map((row) => row.questionId))];
      if (questionIds.length === 0) return undefined;

      await tx
        .update(userQuestionState)
        .set({ wrongAt: null })
        .where(
          and(
            eq(userQuestionState.userId, ctx.userId),
            inArray(userQuestionState.questionId, questionIds),
          ),
        );
      return undefined;
    },
  };
}
