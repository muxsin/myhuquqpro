'use client';

import { useTranslations } from 'next-intl';

export type SectionTranslator = (key: string, values?: Record<string, string | number>) => string;

export function useSectionTranslations(namespace: string): SectionTranslator {
  const t = useTranslations() as unknown as SectionTranslator;
  return (key, values) => t(`${namespace}.${key}`, values);
}
