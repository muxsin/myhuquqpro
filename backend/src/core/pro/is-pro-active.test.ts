import { describe, expect, it } from 'vitest';
import { isProActive } from './is-pro-active.js';

describe('isProActive', () => {
  const now = new Date('2026-06-01T12:00:00.000Z');

  it('returns true for active PRO users with proUntil strictly after now', () => {
    expect(isProActive({ role: 'user', proUntil: new Date('2026-06-01T12:00:00.001Z') }, now)).toBe(
      true,
    );
  });

  it('returns false when proUntil is null, equal to now, or in the past for regular users', () => {
    expect(isProActive({ role: 'user', proUntil: null }, now)).toBe(false);
    expect(isProActive({ role: 'user', proUntil: new Date(now.getTime()) }, now)).toBe(false);
    expect(isProActive({ role: 'user', proUntil: new Date('2026-06-01T11:59:59.999Z') }, now)).toBe(
      false,
    );
  });

  it('returns true for admins regardless of proUntil', () => {
    expect(isProActive({ role: 'admin', proUntil: null }, now)).toBe(true);
    expect(
      isProActive({ role: 'admin', proUntil: new Date('2020-01-01T00:00:00.000Z') }, now),
    ).toBe(true);
  });

  it('uses current time by default when now is omitted', () => {
    expect(isProActive({ role: 'user', proUntil: new Date(Date.now() + 60_000) })).toBe(true);
    expect(isProActive({ role: 'user', proUntil: new Date(Date.now() - 60_000) })).toBe(false);
  });
});
