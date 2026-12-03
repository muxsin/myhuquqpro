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
      res.set('Cache-Control', 'no-store').json(await service.ready());
    },
  };
}
