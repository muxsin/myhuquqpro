import { describe, expect, it } from 'vitest';
import { MS_PER_DAY } from './constants.js';
import {
  DUEL_CREATE_RATE_LIMIT,
  DUEL_CREATE_RATE_WINDOW_MS,
  DUEL_LINK_SECONDS_PER_QUESTION,
  DUEL_LINK_TTL_DAYS,
  DUEL_LINK_TTL_MS,
  DUEL_LIVE_COUNTDOWN_MS,
  DUEL_LIVE_NEXT_QUESTION_DELAY_MS,
  DUEL_LIVE_RECONNECT_WINDOW_MS,
  DUEL_LIVE_SECONDS_PER_QUESTION,
  DUEL_LIVE_STATE_KEY_PREFIX,
  DUEL_LIVE_STATE_TTL_SECONDS,
  DUEL_LIVE_WAITING_TTL_MS,
  DUEL_NAME_MAX_LENGTH,
  DUEL_PAGE_SIZE_DEFAULT,
  DUEL_PAGE_SIZE_MAX,
  DUEL_QUESTION_COUNT,
  DUEL_SLUG_ALPHABET,
  DUEL_SLUG_LENGTH,
  DUEL_SLUG_RE,
} from './duels.js';

describe('duels config', () => {
  it('defines link duel constants and live placeholders', () => {
    expect(DUEL_QUESTION_COUNT).toBe(25);
    expect(DUEL_LINK_TTL_DAYS).toBe(7);
    expect(DUEL_LINK_TTL_MS).toBe(7 * MS_PER_DAY);
    expect(DUEL_LINK_SECONDS_PER_QUESTION).toBe(0);
    expect(DUEL_NAME_MAX_LENGTH).toBe(60);
    expect(DUEL_CREATE_RATE_LIMIT).toBe(10);
    expect(DUEL_CREATE_RATE_WINDOW_MS).toBe(3_600_000);
    expect(DUEL_PAGE_SIZE_DEFAULT).toBe(10);
    expect(DUEL_PAGE_SIZE_MAX).toBe(50);

    expect(DUEL_SLUG_LENGTH).toBe(10);
    expect(DUEL_SLUG_ALPHABET.length).toBeGreaterThanOrEqual(32);
    expect(DUEL_SLUG_RE.test('AbCd2345Xy')).toBe(true);
    expect(DUEL_SLUG_RE.test('bad!slug')).toBe(false);
    expect(DUEL_SLUG_RE.test('abc')).toBe(false);

    expect(DUEL_LIVE_SECONDS_PER_QUESTION).toBe(30);
    expect(DUEL_LIVE_WAITING_TTL_MS).toBe(15 * 60_000);
    expect(DUEL_LIVE_COUNTDOWN_MS).toBe(3_000);
    expect(DUEL_LIVE_NEXT_QUESTION_DELAY_MS).toBe(1_000);
    expect(DUEL_LIVE_RECONNECT_WINDOW_MS).toBe(30_000);
    expect(DUEL_LIVE_STATE_TTL_SECONDS).toBe(3_600);
    expect(DUEL_LIVE_STATE_KEY_PREFIX).toBe('mhp:duel:');
  });
});
