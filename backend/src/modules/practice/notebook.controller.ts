import type { RequestHandler } from 'express';
import { getAuthUser } from '../../core/auth/guards.js';
import type {
  NotebookDeleteQuery,
  NotebookGetQuery,
  NotebookQuestionParams,
} from './notebook.schema.js';
import type { NotebookService } from './notebook.service.js';

export type NotebookController = {
  list: RequestHandler;
  saveQuestion: RequestHandler;
  unsaveQuestion: RequestHandler;
  removeWrongQuestion: RequestHandler;
  clearTab: RequestHandler;
};

export function createNotebookController(service: NotebookService): NotebookController {
  return {
    list: async (req, res) => {
      const user = getAuthUser(req);
      const { tab, page, size } = req.query as unknown as NotebookGetQuery;
      const result = await service.list(user.id, tab, page, size);
      res.status(200).json(result);
    },

    saveQuestion: async (req, res) => {
      const user = getAuthUser(req);
      const { questionId } = req.params as NotebookQuestionParams;
      const result = await service.saveQuestion(user.id, questionId);
      res.status(200).json(result);
    },

    unsaveQuestion: async (req, res) => {
      const user = getAuthUser(req);
      const { questionId } = req.params as NotebookQuestionParams;
      const result = await service.unsaveQuestion(user.id, questionId);
      res.status(200).json(result);
    },

    removeWrongQuestion: async (req, res) => {
      const user = getAuthUser(req);
      const { questionId } = req.params as NotebookQuestionParams;
      const result = await service.removeWrongQuestion(user.id, questionId);
      res.status(200).json(result);
    },

    clearTab: async (req, res) => {
      const user = getAuthUser(req);
      const { tab } = req.query as NotebookDeleteQuery;
      const result = await service.clearTab(user.id, tab);
      res.status(200).json(result);
    },
  };
}
