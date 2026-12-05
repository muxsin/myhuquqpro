import type { AuthUser } from '../auth/active-user.js';

export type ProSubject = Pick<AuthUser, 'role' | 'proUntil'>;

export function isProActive(user: ProSubject, now: Date = new Date()): boolean {
  return (
    user.role === 'admin' || (user.proUntil !== null && user.proUntil.getTime() > now.getTime())
  );
}
