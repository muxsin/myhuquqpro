import { z } from 'zod';
import { ATTEMPT_GRADES } from '../attempts/policy.js';
import { findUserLevel } from '../attempts/user-level.js';
import type { UserLevel } from '../attempts/user-level.js';
import { APP_LOCALES, DEFAULT_LOCALE } from '../config/constants.js';
import type { AppLocale } from '../config/constants.js';
import { RANK_KEYS, getRankForXp } from '../config/ranks.js';
import type { Executor } from '../db/tx.js';
import type { AuthUser } from './active-user.js';

export const sessionRankSchema = z.object({
  key: z.enum(RANK_KEYS),
  label: z.string().min(1),
  icon: z.string().min(1),
  minXp: z.number().int().nonnegative(),
  nextMinXp: z.number().int().positive().nullable(),
  nextLabel: z.string().min(1).nullable(),
});

export const sessionUserSchema = z.object({
  id: z.string().min(1),
  email: z.email().nullable(),
  name: z.string(),
  role: z.enum(['user', 'admin']),
  isOwner: z.boolean(),
  locale: z.enum(APP_LOCALES),
  proUntil: z.string().nullable(),
  coins: z.number().int().nonnegative(),
  xp: z.number().int().nonnegative(),
  rank: sessionRankSchema,
  attemptsCount: z.number().int().nonnegative(),
  bestPercent: z.number().nullable(),
  bestGrade: z.string().nullable(),
  level: z
    .object({
      percent: z.number().int().min(0).max(100),
      grade: z.enum(ATTEMPT_GRADES),
    })
    .nullable(),
});

export type SessionUser = z.infer<typeof sessionUserSchema>;

export function toSessionUser(user: AuthUser, level: UserLevel | null): SessionUser {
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
    rank: getRankForXp(user.xp),
    attemptsCount: user.attemptsCount,
    bestPercent: user.bestPercent,
    bestGrade: user.bestGrade,
    level,
  };
}

export async function loadSessionUser(executor: Executor, user: AuthUser): Promise<SessionUser> {
  return toSessionUser(user, await findUserLevel(executor, user.id));
}
