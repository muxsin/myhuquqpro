import { z } from 'zod';
import { sessionUserSchema, toSessionUser } from '../../core/auth/session-user.js';
import type { SessionUser } from '../../core/auth/session-user.js';
import {
  APP_LOCALES,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../../core/config/constants.js';

export { sessionUserSchema, toSessionUser };
export type { SessionUser };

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

export const okResponseSchema = z.object({
  ok: z.literal(true),
});

export type RegisterBody = z.infer<typeof registerBodySchema>;
export type LoginBody = z.infer<typeof loginBodySchema>;
export type GoogleBody = z.infer<typeof googleBodySchema>;
export type ForgotPasswordBody = z.infer<typeof forgotPasswordBodySchema>;
export type ResetPasswordBody = z.infer<typeof resetPasswordBodySchema>;
export type OkResponse = z.infer<typeof okResponseSchema>;
