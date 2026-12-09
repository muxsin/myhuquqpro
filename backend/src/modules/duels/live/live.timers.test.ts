import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLiveTimers } from './live.timers.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('createLiveTimers', () => {
  it('schedules and fires timers at the target timestamp and supports rescheduling', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-01T12:00:00.000Z'));
    const timers = createLiveTimers();
    const fired: string[] = [];

    timers.schedule('d1', 'countdown', Date.now() + 3_000, () => {
      fired.push('old');
    });
    expect(timers.has('d1', 'countdown')).toBe(true);
    expect(timers.count('d1')).toBe(1);

    timers.schedule('d1', 'countdown', Date.now() + 5_000, () => {
      fired.push('new');
    });

    await vi.advanceTimersByTimeAsync(4_999);
    expect(fired).toEqual([]);
    expect(timers.has('d1', 'countdown')).toBe(true);

    await vi.advanceTimersByTimeAsync(1);
    expect(fired).toEqual(['new']);
    expect(timers.has('d1', 'countdown')).toBe(false);
    expect(timers.count()).toBe(0);
  });

  it('cancels individual timers, per-duel timers, and all timers', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const timers = createLiveTimers({ unref: false });
    const fired: string[] = [];

    timers.schedule('d1', 'expiry', 1_000, () => {
      fired.push('d1:expiry');
    });
    timers.schedule('d1', 'round_end', 2_000, () => {
      fired.push('d1:round_end');
    });
    timers.schedule('d1', 'reconnect:1', 3_000, () => {
      fired.push('d1:reconnect:1');
    });
    timers.schedule('d2', 'next_round', 1_500, () => {
      fired.push('d2:next_round');
    });
    timers.schedule('d2', 'reconnect:2', 2_500, () => {
      fired.push('d2:reconnect:2');
    });

    expect(timers.count()).toBe(5);
    expect(timers.cancel('d1', 'expiry')).toBe(true);
    expect(timers.cancel('d1', 'expiry')).toBe(false);
    expect(timers.count('d1')).toBe(2);

    expect(timers.cancelAllForDuel('d1')).toBe(2);
    expect(timers.cancelAllForDuel('d1')).toBe(0);
    expect(timers.count('d2')).toBe(2);

    await vi.advanceTimersByTimeAsync(1_500);
    expect(fired).toEqual(['d2:next_round']);

    timers.clearAll();
    expect(timers.count()).toBe(0);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fired).toEqual(['d2:next_round']);
  });

  it('reports async callback errors to onError and keeps rescheduled timers inside callback', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const onError = vi.fn();
    const timers = createLiveTimers({ onError });
    const steps: string[] = [];

    timers.schedule('d1', 'round_end', 1_000, () => {
      steps.push('first');
      timers.schedule('d1', 'round_end', Date.now() + 1_000, () => {
        steps.push('second');
        return Promise.reject(new Error('boom'));
      });
    });

    await vi.advanceTimersByTimeAsync(1_000);
    expect(steps).toEqual(['first']);
    expect(timers.has('d1', 'round_end')).toBe(true);

    await vi.advanceTimersByTimeAsync(1_000);
    await Promise.resolve();
    expect(steps).toEqual(['first', 'second']);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(expect.any(Error), 'd1', 'round_end');
    expect(timers.has('d1', 'round_end')).toBe(false);
  });
});
