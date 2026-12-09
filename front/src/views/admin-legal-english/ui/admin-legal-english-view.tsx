'use client';

import { useTranslations } from 'next-intl';
import { AdminOrderedList } from '@/features/admin-edit-content';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui';
import { COLLOCATIONS_CONFIG, TERMS_CONFIG } from '../model/config';

export function AdminLegalEnglishView() {
  const t = useTranslations('admin.legalEnglish');

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-h2 text-foreground">{t('title')}</h1>
      <Tabs defaultValue="terms" className="flex flex-col gap-4">
        <TabsList className="self-start">
          <TabsTrigger value="terms">{t('tabs.terms')}</TabsTrigger>
          <TabsTrigger value="collocations">{t('tabs.collocations')}</TabsTrigger>
        </TabsList>
        <TabsContent value="terms">
          <AdminOrderedList config={TERMS_CONFIG} headingLevel="h2" />
        </TabsContent>
        <TabsContent value="collocations">
          <AdminOrderedList config={COLLOCATIONS_CONFIG} headingLevel="h2" />
        </TabsContent>
      </Tabs>
    </div>
  );
}
