import { z } from 'zod';
import { DTM_GRADES, RankInfoSchema } from '@/shared/config';
import { LOCALES } from '@/shared/i18n';

export const UserRoleSchema = z.enum(['user', 'admin']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const SessionRankSchema = RankInfoSchema;
export type SessionRank = z.infer<typeof SessionRankSchema>;

export const SessionLevelSchema = z.object({
  percent: z.number().int().min(0).max(100),
  grade: z.enum([...DTM_GRADES, 'not_ready']),
});

export type SessionLevel = z.infer<typeof SessionLevelSchema>;

export const SessionUserSchema = z.object({
  id: z.string().min(1),
  email: z.string().email().nullable(),
  name: z.string(),
  role: UserRoleSchema,
  isOwner: z.boolean(),
  locale: z.enum(LOCALES),
  proUntil: z.string().nullable(),
  coins: z.number().int().nonnegative(),
  xp: z.number().int().nonnegative(),
  rank: SessionRankSchema,
  attemptsCount: z.number().int().nonnegative(),
  bestPercent: z.number().nullable(),
  bestGrade: z.string().nullable(),
  level: SessionLevelSchema.nullable().default(null),
});

type ParsedSessionUser = z.infer<typeof SessionUserSchema>;

export type SessionUser = Omit<ParsedSessionUser, 'level'> & {
  level?: ParsedSessionUser['level'] | undefined;
};

export const LoginInputSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export type LoginInput = z.infer<typeof LoginInputSchema>;

export const RegisterInputSchema = z.object({
  name: z.string().trim().min(2).max(60),
  email: z.string().trim().email(),
  password: z.string().min(8),
  locale: z.enum(LOCALES).optional(),
});

export type RegisterInput = z.infer<typeof RegisterInputSchema>;

export const GoogleLoginInputSchema = z.object({
  credential: z.string().min(1),
});

export type GoogleLoginInput = z.infer<typeof GoogleLoginInputSchema>;

export const ForgotPasswordInputSchema = z.object({
  email: z.string().trim().email(),
});

export type ForgotPasswordInput = z.infer<typeof ForgotPasswordInputSchema>;

export const ResetPasswordInputSchema = z.object({
  token: z.string().trim().min(1),
  password: z.string().min(8),
});

export type ResetPasswordInput = z.infer<typeof ResetPasswordInputSchema>;

export const UpdateProfileInputSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  locale: z.enum(LOCALES).optional(),
});

export type UpdateProfileInput = z.infer<typeof UpdateProfileInputSchema>;
