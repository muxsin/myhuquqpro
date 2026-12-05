import { NOTEBOOK_PAGE_SIZE_DEFAULT } from '../../core/config/constants.js';
import { withTx } from '../../core/db/tx.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import {
  clearNotebookTab,
  clearSavedQuestion,
  clearWrongQuestion,
  countNotebookTabs,
  findNotebookItems,
  isQuestionActive,
  markQuestionSavedIfSeen,
} from './notebook.repository.js';
import type { NotebookItemRow } from './notebook.repository.js';
import type {
  NotebookClearResponse,
  NotebookItem,
  NotebookRemoveWrongResponse,
  NotebookResponse,
  NotebookSavedResponse,
  NotebookTab,
} from './notebook.schema.js';

export type NotebookServiceDeps = {
  db: RootDatabase;
  now?: (() => Date) | undefined;
};

export type NotebookService = {
  list: (
    userId: string,
    tab: NotebookTab,
    page?: number,
    size?: number,
  ) => Promise<NotebookResponse>;
  saveQuestion: (userId: string, questionId: string) => Promise<NotebookSavedResponse>;
  unsaveQuestion: (userId: string, questionId: string) => Promise<NotebookSavedResponse>;
  removeWrongQuestion: (userId: string, questionId: string) => Promise<NotebookRemoveWrongResponse>;
  clearTab: (userId: string, tab: NotebookTab) => Promise<NotebookClearResponse>;
};

function toNotebookItem(row: NotebookItemRow): NotebookItem {
  return {
    questionId: row.questionId,
    topicId: row.topicId,
    topicName: row.topicName,
    type: row.type,
    text: row.text,
    options: row.options,
    correctIndex: row.correctIndex,
    displayAnswer: row.displayAnswer,
    explanation: row.explanation,
    wrongAt: row.wrongAt ? row.wrongAt.toISOString() : null,
    savedAt: row.savedAt ? row.savedAt.toISOString() : null,
  };
}

export function createNotebookService({ db, now }: NotebookServiceDeps): NotebookService {
  const getNow = now ?? (() => new Date());

  return {
    async list(userId, tab, page = 1, size = NOTEBOOK_PAGE_SIZE_DEFAULT) {
      const [rows, counts] = await Promise.all([
        findNotebookItems(db, userId, tab, page, size),
        countNotebookTabs(db, userId),
      ]);
      return {
        items: rows.map(toNotebookItem),
        counts,
        page,
        size,
      };
    },

    async saveQuestion(userId, questionId) {
      const currentTime = getNow();
      await withTx(db, async (tx) => {
        const active = await isQuestionActive(tx, questionId);
        if (!active) {
          throw new AppError('NOT_FOUND', 'Question not found');
        }
        const saved = await markQuestionSavedIfSeen(tx, userId, questionId, currentTime);
        if (!saved) {
          throw new AppError('FORBIDDEN', 'Question has not been seen yet');
        }
      });
      return { saved: true };
    },

    async unsaveQuestion(userId, questionId) {
      await clearSavedQuestion(db, userId, questionId);
      return { saved: false };
    },

    async removeWrongQuestion(userId, questionId) {
      await clearWrongQuestion(db, userId, questionId);
      return { ok: true };
    },

    async clearTab(userId, tab) {
      const cleared = await clearNotebookTab(db, userId, tab);
      return { cleared };
    },
  };
}
