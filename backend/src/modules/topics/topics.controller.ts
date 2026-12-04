import type { RequestHandler } from 'express';
import type { TopicsService } from './topics.service.js';

export type TopicsController = {
  listTopics: RequestHandler;
};

export function createTopicsController(service: TopicsService): TopicsController {
  return {
    listTopics: async (_req, res) => {
      const result = await service.listTopics();
      res.status(200).json(result);
    },
  };
}
