'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from '@/shared/ui';
import { listLandingPages, updateLandingPage } from '../api/landing-api';
import type { LandingPage } from './landing-fields';
import { contentKeys } from './query-keys';

const LANDING_KEY = contentKeys.list('/admin/landing-pages');

export function useLandingPages() {
  const t = useTranslations('admin.content');
  const queryClient = useQueryClient();

  const query = useQuery<LandingPage[]>({
    queryKey: LANDING_KEY,
    queryFn: ({ signal }) => listLandingPages(signal),
  });

  const update = useMutation({
    mutationFn: ({ slug, payload }: { slug: string; payload: Record<string, unknown> }) =>
      updateLandingPage(slug, payload),
    onSuccess: async () => {
      toast.success(t('saved'));
      await queryClient.invalidateQueries({ queryKey: LANDING_KEY });
    },
  });

  return { query, update };
}
