import type * as NextNavigationModule from 'next/navigation';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';

const { setRequestLocaleMock, notFoundMock } = vi.hoisted(() => ({
  setRequestLocaleMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
  getTranslations: async () => {
    const bundle = uzMessages.profile as Record<string, unknown>;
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

vi.mock('@/views/profile', () => ({
  ProfileView: () => <div data-testid="profile-view" />,
}));

import ProfilePage, { generateMetadata } from './page';

describe('app/[locale]/(public)/profil/page', () => {
  beforeEach(() => {
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
  });

  it('builds metadata, rejects invalid locale, and renders ProfileView', async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ locale: 'uz' }) });
    expect(meta.title).toBe(uzMessages.profile.metaTitle);
    expect(await generateMetadata({ params: Promise.resolve({ locale: 'de' }) })).toEqual({});

    await expect(ProfilePage({ params: Promise.resolve({ locale: 'de' }) })).rejects.toThrow(
      'NEXT_NOT_FOUND',
    );

    const html = renderToStaticMarkup(
      await ProfilePage({ params: Promise.resolve({ locale: 'uz' }) }),
    );
    expect(html).toContain('data-testid="profile-view"');
  });
});
