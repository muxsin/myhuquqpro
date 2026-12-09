'use client';

import type { ReactNode } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs';

export type LocaleTabsProps<TLocale extends string> = {
  locales: readonly TLocale[];
  labels: Record<TLocale, string>;
  renderPanel: (locale: TLocale) => ReactNode;
  defaultLocale?: TLocale | undefined;
};

export function LocaleTabs<TLocale extends string>({
  locales,
  labels,
  renderPanel,
  defaultLocale,
}: LocaleTabsProps<TLocale>) {
  const first = defaultLocale ?? locales[0];
  return (
    <Tabs defaultValue={first} className="flex flex-col gap-3">
      <TabsList className="self-start">
        {locales.map((locale) => (
          <TabsTrigger key={locale} value={locale}>
            {labels[locale]}
          </TabsTrigger>
        ))}
      </TabsList>
      {locales.map((locale) => (
        <TabsContent key={locale} value={locale} className="flex flex-col gap-4">
          {renderPanel(locale)}
        </TabsContent>
      ))}
    </Tabs>
  );
}
