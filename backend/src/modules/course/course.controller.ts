import type { RequestHandler } from 'express';
import { getAuthUser } from '../../core/auth/guards.js';
import type { CourseTopicParams } from './course.schema.js';
import type { CourseService } from './course.service.js';

export type CourseController = {
  listCourse: RequestHandler;
  getWorkspace: RequestHandler;
  markRead: RequestHandler;
};

export function createCourseController(service: CourseService): CourseController {
  return {
    listCourse: async (req, res) => {
      const result = await service.listCourse(req.user?.id ?? null);
      res.status(200).json(result);
    },

    getWorkspace: async (req, res) => {
      const { topicId } = req.params as CourseTopicParams;
      const result = await service.getWorkspace(topicId, req.user?.id ?? null);
      res.status(200).json(result);
    },

    markRead: async (req, res) => {
      const user = getAuthUser(req);
      const { topicId } = req.params as CourseTopicParams;
      const result = await service.markRead(user.id, topicId);
      res.status(200).json(result);
    },
  };
}
