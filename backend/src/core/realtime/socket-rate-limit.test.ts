import { describe, expect, it, vi } from 'vitest';
import type { Event } from 'socket.io';
import { attachSocketRateLimit, createSocketRateLimiter } from './socket-rate-limit.js';
import type { RateLimitedSocket, SocketRateLimitResult } from './socket-rate-limit.js';

describe('createSocketRateLimiter', () => {
  it('allows 10 events per 1 s window and drops extras with shouldDisconnect: false', () => {
    let nowMs = 1_000;
    const limiter = createSocketRateLimiter({ now: () => new Date(nowMs) });

    for (let i = 0; i < 10; i += 1) {
      expect(limiter.consume()).toEqual({ allowed: true, shouldDisconnect: false });
    }

    for (let i = 0; i < 5; i += 1) {
      expect(limiter.consume()).toEqual({ allowed: false, shouldDisconnect: false });
    }

    nowMs = 1_999;
    expect(limiter.consume()).toEqual({ allowed: false, shouldDisconnect: false });

    nowMs = 2_000;
    for (let i = 0; i < 10; i += 1) {
      expect(limiter.consume()).toEqual({ allowed: true, shouldDisconnect: false });
    }
    expect(limiter.consume()).toEqual({ allowed: false, shouldDisconnect: false });
  });

  it('disconnects on the 3rd over-limit 1 s window within 60 s, counting each 1 s window once', () => {
    let nowMs = 10_000;
    const limiter = createSocketRateLimiter({ now: () => new Date(nowMs) });

    const exceedWindow = (): SocketRateLimitResult => {
      for (let i = 0; i < 10; i += 1) {
        expect(limiter.consume()).toEqual({ allowed: true, shouldDisconnect: false });
      }
      const firstOver = limiter.consume();
      for (let i = 0; i < 4; i += 1) {
        expect(limiter.consume()).toEqual(firstOver);
      }
      return firstOver;
    };

    expect(exceedWindow()).toEqual({ allowed: false, shouldDisconnect: false });

    nowMs = 11_000;
    expect(exceedWindow()).toEqual({ allowed: false, shouldDisconnect: false });

    nowMs = 69_999;
    expect(exceedWindow()).toEqual({ allowed: false, shouldDisconnect: true });

    nowMs = 200_000;
    expect(limiter.consume()).toEqual({ allowed: false, shouldDisconnect: true });
  });

  it('expires over-limit windows after 60 s', () => {
    let nowMs = 0;
    const limiter = createSocketRateLimiter({ now: () => new Date(nowMs) });

    const triggerOverLimit = (): SocketRateLimitResult => {
      for (let i = 0; i < 10; i += 1) {
        limiter.consume();
      }
      return limiter.consume();
    };

    expect(triggerOverLimit()).toEqual({ allowed: false, shouldDisconnect: false });

    nowMs = 10_000;
    expect(triggerOverLimit()).toEqual({ allowed: false, shouldDisconnect: false });

    nowMs = 60_000;
    expect(triggerOverLimit()).toEqual({ allowed: false, shouldDisconnect: false });

    nowMs = 65_000;
    expect(triggerOverLimit()).toEqual({ allowed: false, shouldDisconnect: true });
  });
});

describe('attachSocketRateLimit', () => {
  it('forwards allowed events, drops extras via onRateLimited, and disconnects on 3rd violation', () => {
    let nowMs = 1_000;
    let middleware: ((packet: Event, next: (err?: Error) => void) => void) | undefined;
    const disconnect = vi.fn();
    const onRateLimited = vi.fn();
    const socket: RateLimitedSocket = {
      use: (fn) => {
        middleware = fn;
      },
      disconnect,
    };

    attachSocketRateLimit(socket, {
      now: () => new Date(nowMs),
      onRateLimited,
    });

    expect(middleware).toBeDefined();
    const dispatch = (): boolean => {
      let forwarded = false;
      middleware!(['duel:answer', { questionIndex: 0, choice: 1 }], () => {
        forwarded = true;
      });
      return forwarded;
    };

    for (let i = 0; i < 10; i += 1) {
      expect(dispatch()).toBe(true);
    }
    expect(dispatch()).toBe(false);
    expect(dispatch()).toBe(false);
    expect(onRateLimited).toHaveBeenCalledTimes(2);
    expect(onRateLimited).toHaveBeenLastCalledWith({ allowed: false, shouldDisconnect: false });
    expect(disconnect).not.toHaveBeenCalled();

    nowMs = 2_000;
    for (let i = 0; i < 10; i += 1) {
      expect(dispatch()).toBe(true);
    }
    expect(dispatch()).toBe(false);
    expect(disconnect).not.toHaveBeenCalled();

    nowMs = 3_000;
    for (let i = 0; i < 10; i += 1) {
      expect(dispatch()).toBe(true);
    }
    expect(dispatch()).toBe(false);
    expect(onRateLimited).toHaveBeenLastCalledWith({ allowed: false, shouldDisconnect: true });
    expect(disconnect).toHaveBeenCalledWith(true);
  });
});
