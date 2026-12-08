import type { RequestHandler } from 'express';
import { AppError } from './app-error.js';

export function createRequireSameOrigin(appUrl: string): RequestHandler {
  const expectedOrigin = new URL(appUrl).origin;
  if (expectedOrigin === 'null') {
    throw new Error('appUrl must have a non-null origin');
  }

  return (req, _res, next) => {
    const rawOrigin = req.headers.origin;
    if (typeof rawOrigin !== 'string' || rawOrigin.length === 0) {
      next(new AppError('FORBIDDEN', 'Invalid request origin'));
      return;
    }

    let parsedOrigin: string;
    try {
      parsedOrigin = new URL(rawOrigin).origin;
    } catch {
      next(new AppError('FORBIDDEN', 'Invalid request origin'));
      return;
    }

    if (parsedOrigin === 'null' || parsedOrigin !== expectedOrigin) {
      next(new AppError('FORBIDDEN', 'Invalid request origin'));
      return;
    }

    next();
  };
}
