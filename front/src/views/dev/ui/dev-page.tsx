import { useTranslations } from 'next-intl';
import { DevFrame, type DevFrameLabels } from './dev-frame';
import { OwnerBar } from './owner-bar';

export function DevPage() {
  const t = useTranslations('dev');
  const frameLabels: DevFrameLabels = {
    frameTitle: t('frameTitle'),
    loadingLabel: t('loadingLabel'),
    fallbackTitle: t('fallbackTitle'),
    fallbackDescription: t('fallbackDescription'),
    fallbackAction: t('fallbackAction'),
  };

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-canvas">
      <OwnerBar />
      <main className="relative h-[calc(100dvh-48px)] w-full flex-1 overflow-hidden">
        <DevFrame labels={frameLabels} />
      </main>
    </div>
  );
}
