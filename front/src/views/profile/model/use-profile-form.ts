'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import {
  mapAuthApiError,
  sessionKeys,
  updateProfile,
  UpdateProfileInputSchema,
  type SessionUser,
} from '@/entities/session';
import { ApiError } from '@/shared/api';
import { LOCALES, usePathname, useRouter, type AppLocale } from '@/shared/i18n';

export type ProfileField = 'name';

export function useProfileForm(user: SessionUser) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const currentLocale = useLocale() as AppLocale;
  const tAuth = useTranslations('auth');
  const tProfile = useTranslations('profile');

  const [name, setName] = useState(user.name.trim());
  const [locale, setLocale] = useState<AppLocale>(user.locale);
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);

  const isDirty = name.trim() !== user.name.trim() || locale !== user.locale;

  const mutation = useMutation({
    mutationFn: updateProfile,
    onSuccess: (updatedUser) => {
      queryClient.setQueryData(sessionKeys.me(), updatedUser);
      toast.success(tProfile('saved'));
      if (updatedUser.locale !== currentLocale) {
        router.replace(pathname, { locale: updatedUser.locale });
      }
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) {
        queryClient.setQueryData(sessionKeys.me(), null);
        void queryClient.invalidateQueries({ queryKey: sessionKeys.me() });
        return;
      }
      const mapped = mapAuthApiError<ProfileField>(error, tAuth, ['name']);
      setNameError(mapped.fieldErrors.name);
      setFormError(mapped.formError);
    },
  });

  const handleNameChange = (value: string) => {
    setName(value);
    if (nameError || formError) {
      setNameError(undefined);
      setFormError(null);
    }
  };

  const handleLocaleChange = (value: string) => {
    if ((LOCALES as readonly string[]).includes(value)) {
      setLocale(value as AppLocale);
      if (formError) {
        setFormError(null);
      }
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const parsed = UpdateProfileInputSchema.safeParse({ name, locale });
    if (!parsed.success) {
      setNameError(tAuth('validation.nameLength'));
      return;
    }

    setNameError(undefined);
    mutation.mutate({
      name: parsed.data.name,
      locale: parsed.data.locale,
    });
  };

  return {
    name,
    locale,
    nameError,
    formError,
    isDirty,
    isPending: mutation.isPending,
    setName: handleNameChange,
    setLocale: handleLocaleChange,
    handleSubmit,
  };
}
