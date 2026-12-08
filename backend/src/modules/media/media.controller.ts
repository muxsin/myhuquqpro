import type { RequestHandler } from 'express';
import type { ListLecturesQuery, ListVideosQuery } from './media.schema.js';
import type { MediaService } from './media.service.js';

export type MediaController = {
  listVideos: RequestHandler;
  listLectures: RequestHandler;
};

export function createMediaController(service: MediaService): MediaController {
  return {
    listVideos: async (req, res) => {
      const query = req.query as unknown as ListVideosQuery;
      const result = await service.listVideos(query);
      res.status(200).json(result);
    },

    listLectures: async (req, res) => {
      const query = req.query as unknown as ListLecturesQuery;
      const result = await service.listLectures(query);
      res.status(200).json(result);
    },
  };
}
