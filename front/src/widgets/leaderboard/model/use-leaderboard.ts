'use client';

import { useQuery } from '@tanstack/react-query';
import { getLeaderboard, leaderboardKeys, type LeaderboardResponse } from '@/entities/attempt';

export type UseLeaderboardOptions = {
  initialData?: LeaderboardResponse | undefined;
};

export function useLeaderboard(options?: UseLeaderboardOptions) {
  return useQuery<LeaderboardResponse>({
    queryKey: leaderboardKeys.top(),
    queryFn: ({ signal }) => getLeaderboard({ signal }),
    ...(options?.initialData !== undefined ? { initialData: options.initialData } : {}),
  });
}
