import { z } from 'zod';
import { sessionRankSchema } from '../../core/auth/session-user.js';

export const leaderboardQuerySchema = z.object({});

export const leaderboardEntrySchema = z.object({
  position: z.number().int().positive(),
  userId: z.string().min(1),
  name: z.string().min(1),
  xp: z.number().int().nonnegative(),
  rank: sessionRankSchema,
  attemptsCount: z.number().int().nonnegative(),
  bestPercent: z.number().int().nullable(),
});

export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;

export const leaderboardTopListSchema = z.array(leaderboardEntrySchema);

export const leaderboardResponseSchema = z.object({
  items: leaderboardTopListSchema,
  myPlace: leaderboardEntrySchema.nullable(),
});

export type LeaderboardResponse = z.infer<typeof leaderboardResponseSchema>;
