import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEV_FRAME_TIMEOUT_MS } from '@/shared/config';
import { useFrameStatus } from './use-frame-status';

describe('useFrameStatus', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts in loading and transitions to fallback after 10 s without load', () => {
    const { result } = renderHook(() => useFrameStatus());

    expect(result.current.status).toBe('loading');

    act(() => {
      vi.advanceTimersByTime(DEV_FRAME_TIMEOUT_MS - 1);
    });
    expect(result.current.status).toBe('loading');

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.status).toBe('fallback');
  });

  it('transitions to loaded on handleLoad and cancels the 10 s fallback timer', () => {
    const { result } = renderHook(() => useFrameStatus());

    act(() => {
      result.current.handleLoad();
    });
    expect(result.current.status).toBe('loaded');
    expect(vi.getTimerCount()).toBe(0);

    act(() => {
      vi.advanceTimersByTime(DEV_FRAME_TIMEOUT_MS);
    });
    expect(result.current.status).toBe('loaded');
  });

  it('transitions to fallback on handleError and cancels the timer', () => {
    const { result } = renderHook(() => useFrameStatus());

    act(() => {
      result.current.handleError();
    });
    expect(result.current.status).toBe('fallback');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears the fallback timer on unmount', () => {
    const clearTimeoutSpy = vi.spyOn(window, 'clearTimeout');
    const { unmount } = renderHook(() => useFrameStatus());

    expect(vi.getTimerCount()).toBe(1);

    unmount();

    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
