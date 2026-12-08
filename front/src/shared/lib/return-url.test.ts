import { describe, expect, it } from 'vitest';
import { resolveSafeNextPath } from './return-url';

describe('resolveSafeNextPath', () => {
  const fallback = '/profil';

  it('keeps safe internal paths', () => {
    expect(resolveSafeNextPath('/duel/Abc123xyz', fallback)).toBe('/duel/Abc123xyz');
    expect(resolveSafeNextPath('/testlar?page=2', fallback)).toBe('/testlar?page=2');
  });

  it('strips locale prefixes so next-intl router does not double-prefix', () => {
    expect(resolveSafeNextPath('/ru/duel/Abc123xyz', fallback)).toBe('/duel/Abc123xyz');
    expect(resolveSafeNextPath('/en/duel/Abc123xyz', fallback)).toBe('/duel/Abc123xyz');
    expect(resolveSafeNextPath('/uz', fallback)).toBe('/');
  });

  it('rejects external URLs, protocol-relative paths, backslashes, and schemes', () => {
    expect(resolveSafeNextPath(undefined, fallback)).toBe(fallback);
    expect(resolveSafeNextPath('', fallback)).toBe(fallback);
    expect(resolveSafeNextPath('https://evil.example/duel/x', fallback)).toBe(fallback);
    expect(resolveSafeNextPath('//evil.example/duel/x', fallback)).toBe(fallback);
    expect(resolveSafeNextPath('/\\evil.example', fallback)).toBe(fallback);
    expect(resolveSafeNextPath('javascript:alert(1)', fallback)).toBe(fallback);
    expect(resolveSafeNextPath('/duel/x\nSet-Cookie:a=1', fallback)).toBe(fallback);
    expect(resolveSafeNextPath('/en//evil.com', fallback)).toBe(fallback);
    expect(resolveSafeNextPath('/ru//evil.com', fallback)).toBe(fallback);
    expect(resolveSafeNextPath('/uz//evil.com', fallback)).toBe(fallback);
    expect(resolveSafeNextPath('/en///evil.com', fallback)).toBe(fallback);
  });
});
