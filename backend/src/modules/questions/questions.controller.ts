import type { Request, RequestHandler } from 'express';
import { getAuthUser } from '../../core/auth/guards.js';
import { QUESTION_EXPORT_FILENAME } from '../../core/config/questions.js';
import type { AdminActorContext, QuestionsService } from './questions.service.js';
import type {
  AdminListQuestionsQuery,
  CreateQuestionBody,
  ImportQuestionsBody,
  ImportQuestionsQuery,
  QuestionIdParams,
  UpdateQuestionBody,
} from './questions.schema.js';

export type QuestionsController = {
  list: RequestHandler;
  getById: RequestHandler;
  create: RequestHandler;
  update: RequestHandler;
  remove: RequestHandler;
  exportAll: RequestHandler;
  importAll: RequestHandler;
};

function actorContext(req: Request): AdminActorContext {
  return { actorId: getAuthUser(req).id, ip: req.ip ?? null };
}

export function createQuestionsController(service: QuestionsService): QuestionsController {
  return {
    list: async (req, res) => {
      res
        .status(200)
        .json(await service.adminList(req.query as unknown as AdminListQuestionsQuery));
    },
    getById: async (req, res) => {
      const { id } = req.params as QuestionIdParams;
      res.status(200).json(await service.adminGetById(id));
    },
    create: async (req, res) => {
      res
        .status(201)
        .json(await service.adminCreate(req.body as CreateQuestionBody, actorContext(req)));
    },
    update: async (req, res) => {
      const { id } = req.params as QuestionIdParams;
      res
        .status(200)
        .json(await service.adminUpdate(id, req.body as UpdateQuestionBody, actorContext(req)));
    },
    remove: async (req, res) => {
      const { id } = req.params as QuestionIdParams;
      res.status(200).json(await service.adminDelete(id, actorContext(req)));
    },
    exportAll: async (req, res) => {
      const result = await service.adminExport(req.query);
      res.set('Content-Disposition', `attachment; filename="${QUESTION_EXPORT_FILENAME}"`);
      res.status(200).json(result);
    },
    importAll: async (req, res) => {
      const { dryRun } = req.query as unknown as ImportQuestionsQuery;
      const { items } = req.body as ImportQuestionsBody;
      res.status(200).json(await service.adminImport(items, dryRun, actorContext(req)));
    },
  };
}
