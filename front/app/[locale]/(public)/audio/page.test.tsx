import type * as NextNavigationModule from 'next/navigation';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as LectureEntityModule from '@/entities/lecture';
import type * as ShopEntityModule from '@/entities/shop-item';
import { AUDIO_CHANNEL_SHOP_ITEM_ID } from '@/shared/config';
import uzMessages from '@/shared/i18n/messages/uz.json';

const { getLecturesServerMock, getShopItemsServerMock, setRequestLocaleMock, notFoundMock } =
  vi.hoisted(() => ({
    getLecturesServerMock: vi.fn(),
    getShopItemsServerMock: vi.fn(),
    setRequestLocaleMock: vi.fn(),
    notFoundMock: vi.fn(() => {
      throw new Error('NEXT_NOT_FOUND');
    }),
  }));

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
  getTranslations: async ({ namespace }: { namespace: 'audio' | 'nav' }) => {
    const bundle =
      namespace === 'audio'
        ? (uzMessages.audio as Record<string, unknown>)
        : (uzMessages.nav as Record<string, unknown>);
    return (key: string) => {
      const value = bundle[key];
      return typeof value === 'string' ? value : key;
    };
  },
}));

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return { ...actual, notFound: notFoundMock };
});

vi.mock('@/entities/lecture', async () => {
  const actual = await vi.importActual<typeof LectureEntityModule>('@/entities/lecture');
  return { ...actual, getLecturesServer: getLecturesServerMock };
});

vi.mock('@/entities/shop-item', async () => {
  const actual = await vi.importActual<typeof ShopEntityModule>('@/entities/shop-item');
  return { ...actual, getShopItemsServer: getShopItemsServerMock };
});

vi.mock('@/views/audio', () => ({
  AudioView: ({
    initialData,
    audioChannelItem,
  }: {
    initialData?: { items: unknown[] };
    audioChannelItem?: { id: string };
  }) => (
    <div
      data-testid="audio-view"
      data-lectures={String(initialData?.items.length ?? -1)}
      data-channel={audioChannelItem?.id ?? 'none'}
    />
  ),
}));

import AudioPage, { generateMetadata } from './page';

describe('app/[locale]/(public)/audio/page', () => {
  beforeEach(() => {
    getLecturesServerMock.mockReset();
    getShopItemsServerMock.mockReset();
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
  });

  it('builds metadata, rejects invalid locale, and passes audioChannelItem with fallback', async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ locale: 'uz' }) });
    expect(meta.title).toBe(uzMessages.audio.metaTitle);
    expect(await generateMetadata({ params: Promise.resolve({ locale: 'de' }) })).toEqual({});

    await expect(AudioPage({ params: Promise.resolve({ locale: 'de' }) })).rejects.toThrow(
      'NEXT_NOT_FOUND',
    );

    getLecturesServerMock.mockResolvedValue({ items: [{ id: 'l1' }] });
    getShopItemsServerMock.mockResolvedValue({
      items: [{ id: AUDIO_CHANNEL_SHOP_ITEM_ID }],
    });
    const html = renderToStaticMarkup(
      await AudioPage({ params: Promise.resolve({ locale: 'uz' }) }),
    );
    expect(html).toContain('data-lectures="1"');
    expect(html).toContain(`data-channel="${AUDIO_CHANNEL_SHOP_ITEM_ID}"`);

    getLecturesServerMock.mockRejectedValue(new Error('down'));
    getShopItemsServerMock.mockRejectedValue(new Error('down'));
    const fallbackHtml = renderToStaticMarkup(
      await AudioPage({ params: Promise.resolve({ locale: 'en' }) }),
    );
    expect(fallbackHtml).toContain('data-lectures="-1"');
    expect(fallbackHtml).toContain('data-channel="none"');
  });
});
