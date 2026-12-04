import { z } from 'zod';
import { APP_LOCALES, DEFAULT_LOCALE } from '../config/constants.js';
import type { AppLocale } from '../config/constants.js';
import type { AuthUser } from './active-user.js';

export const sessionUserSchema = z.object({
  id: z.string().min(1),
  email: z.email().nullable(),
  name: z.string().min(1),
  role: z.enum(['user', 'admin']),
  isOwner: z.boolean(),
  locale: z.enum(APP_LOCALES),
  proUntil: z.string().nullable(),
  coins: z.number().int().nonnegative(),
  xp: z.number().int().nonnegative(),
  attemptsCount: z.number().int().nonnegative(),
  bestPercent: z.number().nullable(),
  bestGrade: z.string().nullable(),
});

export type SessionUser = z.infer<typeof sessionUserSchema>;

export function toSessionUser(user: AuthUser): SessionUser {
  const locale: AppLocale = (APP_LOCALES as readonly string[]).includes(user.locale)
    ? (user.locale as AppLocale)
    : DEFAULT_LOCALE;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    isOwner: user.isOwner,
    locale,
    proUntil: user.proUntil ? user.proUntil.toISOString() : null,
    coins: user.coins,
    xp: user.xp,
    attemptsCount: user.attemptsCount,
    bestPercent: user.bestPercent,
    bestGrade: user.bestGrade,
  };
}
