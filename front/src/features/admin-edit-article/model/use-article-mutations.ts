'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  articleKeys,
  createAdminArticle,
  deleteAdminArticle,
  publishAdminArticle,
  unpublishAdminArticle,
  updateAdminArticle,
  type AdminArticleDetail,
  type AdminArticleInput,
} from '@/entities/article';

export function useArticleMutations(articleId: string | undefined) {
  const queryClient = useQueryClient();

  const refresh = async (article?: AdminArticleDetail) => {
    if (article) {
      queryClient.setQueryData(articleKeys.adminDetail(article.id), article);
    }
    await queryClient.invalidateQueries({ queryKey: articleKeys.all });
  };

  const save = useMutation({
    mutationFn: (input: AdminArticleInput) =>
      articleId ? updateAdminArticle(articleId, input) : createAdminArticle(input),
    onSuccess: refresh,
  });

  const publish = useMutation({
    mutationFn: () => publishAdminArticle(articleId ?? ''),
    onSuccess: refresh,
  });

  const unpublish = useMutation({
    mutationFn: () => unpublishAdminArticle(articleId ?? ''),
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: () => deleteAdminArticle(articleId ?? ''),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: articleKeys.adminDetail(articleId ?? '') });
      await queryClient.invalidateQueries({ queryKey: articleKeys.all });
    },
  });

  return { save, publish, unpublish, remove };
}
