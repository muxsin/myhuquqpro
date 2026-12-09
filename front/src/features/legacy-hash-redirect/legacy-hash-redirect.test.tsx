import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEGACY_ARTICLE_SLUGS, resolveLegacyHashTarget } from '@/shared/config';
import type * as I18nModule from '@/shared/i18n';
import { LegacyHashRedirect } from './index';

const { replaceMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ replace: replaceMock }),
  };
});

describe('features/legacy-hash-redirect', () => {
  beforeEach(() => {
    replaceMock.mockReset();
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    window.history.replaceState({}, '', '/');
  });

  it('resolves legacy #maqola=art1..art3 to canonical article slugs', () => {
    expect(resolveLegacyHashTarget('#maqola=art1')).toBe(
      `/maqolalar/${LEGACY_ARTICLE_SLUGS['art1']}`,
    );
    expect(resolveLegacyHashTarget('#maqola=art2')).toBe(
      `/maqolalar/${LEGACY_ARTICLE_SLUGS['art2']}`,
    );
    expect(resolveLegacyHashTarget('#maqola=art3')).toBe(
      `/maqolalar/${LEGACY_ARTICLE_SLUGS['art3']}`,
    );
  });

  it('falls back to /maqolalar for unknown ids and prototype property names', () => {
    expect(resolveLegacyHashTarget('#maqola=unknown')).toBe('/maqolalar');
    expect(resolveLegacyHashTarget('#maqola=')).toBe('/maqolalar');
    expect(resolveLegacyHashTarget('#maqola=__proto__')).toBe('/maqolalar');
    expect(resolveLegacyHashTarget('#maqola=constructor')).toBe('/maqolalar');
  });

  it('resolves #duel hashes to /duel?legacy=1 without decoding payload', () => {
    expect(resolveLegacyHashTarget('#duel=abc')).toBe('/duel?legacy=1');
    expect(resolveLegacyHashTarget('#duel=%ZZ')).toBe('/duel?legacy=1');
    expect(resolveLegacyHashTarget('#duel')).toBe('/duel?legacy=1');
  });

  it('returns null for unrelated or empty hashes', () => {
    expect(resolveLegacyHashTarget('')).toBeNull();
    expect(resolveLegacyHashTarget('#faq')).toBeNull();
  });

  it('redirects on initial mount and on hashchange events', () => {
    window.history.replaceState({}, '', '/#maqola=art2');
    const { container } = render(<LegacyHashRedirect />);

    expect(container).toBeEmptyDOMElement();
    expect(replaceMock).toHaveBeenCalledTimes(1);
    expect(replaceMock).toHaveBeenCalledWith(`/maqolalar/${LEGACY_ARTICLE_SLUGS['art2']}`);

    replaceMock.mockReset();
    window.history.replaceState({}, '', '/#duel=abc');
    window.dispatchEvent(new HashChangeEvent('hashchange'));

    expect(replaceMock).toHaveBeenCalledTimes(1);
    expect(replaceMock).toHaveBeenCalledWith('/duel?legacy=1');

    replaceMock.mockReset();
    window.history.replaceState({}, '', '/#faq');
    window.dispatchEvent(new HashChangeEvent('hashchange'));

    expect(replaceMock).not.toHaveBeenCalled();
  });
});
