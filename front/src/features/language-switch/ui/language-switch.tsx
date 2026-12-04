'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { usePathname, useRouter, type AppLocale } from '@/shared/i18n';
import { SegmentedControl, type SegmentedControlOption } from '@/shared/ui';

const LANGUAGE_OPTIONS: readonly SegmentedControlOption<AppLocale>[] = [
  { value: 'uz', label: 'UZ' },
  { value: 'ru', label: 'RU' },
  { value: 'en', label: 'EN' },
];

export type LanguageSwitchProps = Readonly<{
  size?: 'sm' | 'default' | undefined;
  className?: string | undefined;
}>;

function LanguageSwitchInner({ size = 'sm', className }: LanguageSwitchProps) {
  const locale = useLocale() as AppLocale;
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations('nav');

  const handleLocaleChange = (nextLocale: AppLocale) => {
    const query = searchParams.toString();
    const target = query ? `${pathname}?${query}` : pathname;
    router.replace(target, { locale: nextLocale });
  };

  return (
    <SegmentedControl
      size={size}
      aria-label={t('selectLanguage')}
      options={LANGUAGE_OPTIONS}
      value={locale}
      onValueChange={handleLocaleChange}
      className={className}
    />
  );
}

export function LanguageSwitch({ size = 'sm', className }: LanguageSwitchProps) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations('nav');

  return (
    <Suspense
      fallback={
        <SegmentedControl
          size={size}
          aria-label={t('selectLanguage')}
          options={LANGUAGE_OPTIONS}
          value={locale}
          onValueChange={() => undefined}
          className={className}
        />
      }
    >
      <LanguageSwitchInner size={size} className={className} />
    </Suspense>
  );
}
