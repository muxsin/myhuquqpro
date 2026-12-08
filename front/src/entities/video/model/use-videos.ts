'use client';

import { useQuery } from '@tanstack/react-query';
import { getVideos } from '../api/video-api';
import { videoKeys } from './query-keys';
import type { VideosResponse } from './schemas';

export type UseVideosOptions = {
  topic?: string | undefined;
  initialData?: VideosResponse | undefined;
};

export function useVideos(options?: UseVideosOptions) {
  const query = useQuery<VideosResponse>({
    queryKey: videoKeys.list(options?.topic),
    queryFn: ({ signal }) => getVideos({ topic: options?.topic, signal }),
    ...(options?.initialData !== undefined ? { initialData: options.initialData } : {}),
  });

  return {
    ...query,
    items: query.data?.items ?? [],
  };
}
