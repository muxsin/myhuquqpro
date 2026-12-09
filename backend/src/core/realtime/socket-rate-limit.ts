import type { Event } from 'socket.io';
import {
  SOCKET_EVENT_RATE_LIMIT,
  SOCKET_EVENT_RATE_WINDOW_MS,
  SOCKET_RATE_VIOLATION_MAX,
  SOCKET_RATE_VIOLATION_WINDOW_MS,
} from '../config/duels.js';

export type SocketRateLimitOptions = {
  now?: (() => Date) | undefined;
  limit?: number | undefined;
  windowMs?: number | undefined;
  violationMax?: number | undefined;
  violationWindowMs?: number | undefined;
};

export type SocketRateLimitResult = {
  allowed: boolean;
  shouldDisconnect: boolean;
};

export type SocketRateLimiter = {
  consume: () => SocketRateLimitResult;
};

export type RateLimitedSocket = {
  use: (fn: (packet: Event, next: (err?: Error) => void) => void) => unknown;
  disconnect: (close?: boolean) => unknown;
};

export type AttachSocketRateLimitOptions = SocketRateLimitOptions & {
  onRateLimited?: ((result: SocketRateLimitResult) => void) | undefined;
};

export function createSocketRateLimiter(options: SocketRateLimitOptions = {}): SocketRateLimiter {
  const now = options.now ?? (() => new Date());
  const limit = options.limit ?? SOCKET_EVENT_RATE_LIMIT;
  const windowMs = options.windowMs ?? SOCKET_EVENT_RATE_WINDOW_MS;
  const violationMax = options.violationMax ?? SOCKET_RATE_VIOLATION_MAX;
  const violationWindowMs = options.violationWindowMs ?? SOCKET_RATE_VIOLATION_WINDOW_MS;

  let windowStartMs = Number.NEGATIVE_INFINITY;
  let windowCount = 0;
  let windowViolated = false;
  let disconnected = false;
  let violations: number[] = [];

  return {
    consume: (): SocketRateLimitResult => {
      if (disconnected) {
        return { allowed: false, shouldDisconnect: true };
      }

      const currentMs = now().getTime();
      if (currentMs - windowStartMs >= windowMs) {
        windowStartMs = currentMs;
        windowCount = 0;
        windowViolated = false;
      }

      windowCount += 1;
      if (windowCount <= limit) {
        return { allowed: true, shouldDisconnect: false };
      }

      if (!windowViolated) {
        windowViolated = true;
        violations = violations.filter((ts) => currentMs - ts < violationWindowMs);
        violations.push(currentMs);
        if (violations.length >= violationMax) {
          disconnected = true;
        }
      }

      return { allowed: false, shouldDisconnect: disconnected };
    },
  };
}

export function attachSocketRateLimit(
  socket: RateLimitedSocket,
  options: AttachSocketRateLimitOptions = {},
): SocketRateLimiter {
  const limiter = createSocketRateLimiter(options);

  socket.use((_packet, next) => {
    const result = limiter.consume();
    if (result.allowed) {
      next();
      return;
    }

    options.onRateLimited?.(result);
    if (result.shouldDisconnect) {
      socket.disconnect(true);
    }
  });

  return limiter;
}
