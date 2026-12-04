'use client';

import { useQuery } from '@tanstack/react-query';
import { getLeaderboard, leaderboardKeys, type LeaderboardResponse } from '@/entities/attempt';

export function useLeaderboard() {
  return useQuery<LeaderboardResponse>({
    queryKey: leaderboardKeys.top(),
    queryFn: ({ signal }) => getLeaderboard({ signal }),
  });
}
