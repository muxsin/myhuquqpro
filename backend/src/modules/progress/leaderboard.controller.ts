import type { RequestHandler } from 'express';
import type { LeaderboardService } from './leaderboard.service.js';

export type LeaderboardController = {
  getLeaderboard: RequestHandler;
};

export function createLeaderboardController(service: LeaderboardService): LeaderboardController {
  return {
    getLeaderboard: async (req, res) => {
      const result = await service.getLeaderboard(req.user ?? null);
      res.status(200).json(result);
    },
  };
}
