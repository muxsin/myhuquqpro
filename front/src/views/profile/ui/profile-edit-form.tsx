'use client';

import { useTranslations } from 'next-intl';
import type { SessionUser } from '@/entities/session';
import { LOCALES } from '@/shared/i18n';
import { Button, FormError, SelectField, TextField, type SelectOption } from '@/shared/ui';
import { useProfileForm } from '../model/use-profile-form';

export type ProfileEditFormProps = Readonly<{
  user: SessionUser;
}>;

export function ProfileEditForm({ user }: ProfileEditFormProps) {
  const tAuth = useTranslations('auth');
  const tNav = useTranslations('nav');
  const tProfile = useTranslations('profile');

  const {
    name,
    locale,
    nameError,
    formError,
    isDirty,
    isPending,
    setName,
    setLocale,
    handleSubmit,
  } = useProfileForm(user);

  const localeOptions: readonly SelectOption[] = LOCALES.map((item) => ({
    value: item,
    label: tNav(`locales.${item}`),
  }));

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <TextField
        name="name"
        type="text"
        autoComplete="name"
        label={tAuth('nameLabel')}
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={nameError}
        disabled={isPending}
      />
      <SelectField
        name="locale"
        label={tProfile('localeLabel')}
        options={localeOptions}
        value={locale}
        onValueChange={setLocale}
        disabled={isPending}
      />
      <FormError message={formError} />
      <Button type="submit" loading={isPending} disabled={!isDirty} className="w-full sm:w-auto">
        {tProfile('saveButton')}
      </Button>
    </form>
  );
}
