'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import {
  courseKeys,
  markCourseRead,
  type CourseWorkspaceResponse,
} from '@/entities/course-progress';
import { ApiError } from '@/shared/api';

export type UseMarkLectureReadOptions = {
  topicId: string;
  onMarked?: (() => void) | undefined;
};

export function useMarkLectureRead({ topicId, onMarked }: UseMarkLectureReadOptions) {
  const queryClient = useQueryClient();
  const t = useTranslations('course');
  const inFlightRef = useRef(false);

  useEffect(() => {
    return () => {
      inFlightRef.current = false;
    };
  }, []);

  const mutation = useMutation({
    mutationFn: () => markCourseRead(topicId),
    onSuccess: ({ progress }) => {
      queryClient.setQueriesData<CourseWorkspaceResponse>(
        { queryKey: courseKeys.workspacePrefix(topicId) },
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            progress,
            stages: {
              ...prev.stages,
              s1Read: progress.readAt !== null,
              s2Unlocked: progress.readAt !== null,
            },
          };
        },
      );
      void queryClient.invalidateQueries({ queryKey: courseKeys.all });
      toast.success(t('readMarkedToast'));
      onMarked?.();
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          toast.error(t('errors.authRequired'));
          return;
        }
        if (error.status === 429 || error.code === 'RATE_LIMITED') {
          toast.error(t('errors.rateLimited'));
          return;
        }
      }
      toast.error(t('errors.markReadFailed'));
    },
    onSettled: () => {
      inFlightRef.current = false;
    },
  });

  const markRead = () => {
    if (inFlightRef.current || mutation.isPending) {
      return;
    }
    inFlightRef.current = true;
    mutation.mutate();
  };

  return {
    markRead,
    isPending: mutation.isPending,
  };
}
