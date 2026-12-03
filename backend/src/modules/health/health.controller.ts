import type { RequestHandler } from 'express';
import type { HealthService } from './health.service.js';

export type HealthController = {
  live: RequestHandler;
  ready: RequestHandler;
};

export function createHealthController(service: HealthService): HealthController {
  return {
    live: (_req, res) => {
      res.set('Cache-Control', 'no-store').json(service.live());
    },
    ready: async (_req, res) => {
      const body = await service.ready();
      res
        .set('Cache-Control', 'no-store')
        .status(body.postgres ? 200 : 503)
        .json(body);
    },
  };
}
