import { z } from 'zod';
import type { AuthUser } from '../../core/auth/active-user.js';
import {
  APP_LOCALES,
  DEFAULT_LOCALE,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../../core/config/constants.js';
import type { AppLocale } from '../../core/config/constants.js';

const normalizedEmailSchema = z
  .string()
  .trim()
  .pipe(z.email())
  .transform((value) => value.toLowerCase());

export const registerBodySchema = z.object({
  name: z.string().trim().min(2).max(60),
  email: normalizedEmailSchema,
  password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
  locale: z.enum(APP_LOCALES).optional(),
});

export const loginBodySchema = z.object({
  email: normalizedEmailSchema,
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});

export const googleBodySchema = z.object({
  credential: z.string().trim().min(1),
});

export const forgotPasswordBodySchema = z.object({
  email: normalizedEmailSchema,
});

export const resetPasswordBodySchema = z.object({
  token: z.string().trim().min(1),
  password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
});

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

export const okResponseSchema = z.object({
  ok: z.literal(true),
});

export type RegisterBody = z.infer<typeof registerBodySchema>;
export type LoginBody = z.infer<typeof loginBodySchema>;
export type GoogleBody = z.infer<typeof googleBodySchema>;
export type ForgotPasswordBody = z.infer<typeof forgotPasswordBodySchema>;
export type ResetPasswordBody = z.infer<typeof resetPasswordBodySchema>;
export type SessionUser = z.infer<typeof sessionUserSchema>;
export type OkResponse = z.infer<typeof okResponseSchema>;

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
