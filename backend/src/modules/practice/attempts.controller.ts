import type { Request, RequestHandler } from 'express';
import { readCookie, setGuestCookie } from '../../core/auth/cookies.js';
import { GUEST_COOKIE_NAME } from '../../core/config/constants.js';
import type {
  AttemptIdParams,
  CreateAttemptBody,
  SubmitAnswerBody,
  ToggleFlagBody,
} from './attempts.schema.js';
import type { AttemptActor, AttemptsService } from './attempts.service.js';

export type AttemptsControllerDeps = {
  service: AttemptsService;
  cookieSecure: boolean;
};

export type AttemptsController = {
  create: RequestHandler;
  getActive: RequestHandler;
  getById: RequestHandler;
  submitAnswer: RequestHandler;
  toggleFlag: RequestHandler;
  finish: RequestHandler;
};

function readActor(req: Request): AttemptActor {
  return {
    user: req.user ?? null,
    guestToken: readCookie(req, GUEST_COOKIE_NAME) ?? null,
  };
}

export function createAttemptsController({
  service,
  cookieSecure,
}: AttemptsControllerDeps): AttemptsController {
  return {
    create: async (req, res) => {
      const result = await service.createAttempt(readActor(req), req.body as CreateAttemptBody);
      if (result.guestTokenToSet) {
        setGuestCookie(res, result.guestTokenToSet, cookieSecure);
      }
      res.status(201).json(result.attempt);
    },

    getActive: async (req, res) => {
      const attempt = await service.getActiveAttempt(readActor(req));
      res.status(200).json({ attempt });
    },

    getById: async (req, res) => {
      const { id } = req.params as AttemptIdParams;
      const attempt = await service.getAttempt(readActor(req), id);
      res.status(200).json(attempt);
    },

    submitAnswer: async (req, res) => {
      const { id } = req.params as AttemptIdParams;
      const result = await service.submitAnswer(readActor(req), id, req.body as SubmitAnswerBody);
      res.status(200).json(result);
    },

    toggleFlag: async (req, res) => {
      const { id } = req.params as AttemptIdParams;
      const { position } = req.body as ToggleFlagBody;
      const result = await service.toggleFlag(readActor(req), id, position);
      res.status(200).json(result);
    },

    finish: async (req, res) => {
      const { id } = req.params as AttemptIdParams;
      const attempt = await service.finishAttempt(readActor(req), id);
      res.status(200).json(attempt);
    },
  };
}
