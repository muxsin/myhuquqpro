import { z } from 'zod';
import { httpClient } from '@/shared/api';
import {
  SessionUserSchema,
  type ForgotPasswordInput,
  type GoogleLoginInput,
  type LoginInput,
  type RegisterInput,
  type ResetPasswordInput,
  type SessionUser,
  type UpdateProfileInput,
} from '../model/schemas';

const VoidOrOkSchema = z.union([z.object({ ok: z.boolean() }), z.undefined()]);

export type GetMeOptions = {
  signal?: AbortSignal | undefined;
};

export function getMe(options?: GetMeOptions): Promise<SessionUser> {
  return httpClient.get('/auth/me', {
    schema: SessionUserSchema,
    signal: options?.signal,
  });
}

export function login(input: LoginInput): Promise<SessionUser> {
  return httpClient.post('/auth/login', input, {
    schema: SessionUserSchema,
  });
}

export function register(input: RegisterInput): Promise<SessionUser> {
  return httpClient.post('/auth/register', input, {
    schema: SessionUserSchema,
  });
}

export function googleLogin(input: GoogleLoginInput): Promise<SessionUser> {
  return httpClient.post('/auth/google', input, {
    schema: SessionUserSchema,
  });
}

export async function logout(): Promise<void> {
  await httpClient.post('/auth/logout', undefined, {
    schema: VoidOrOkSchema,
    skipAuthRefresh: true,
  });
}

export async function forgotPassword(input: ForgotPasswordInput): Promise<void> {
  await httpClient.post('/auth/password/forgot', input, {
    schema: VoidOrOkSchema,
    skipAuthRefresh: true,
  });
}

export async function resetPassword(input: ResetPasswordInput): Promise<void> {
  await httpClient.post('/auth/password/reset', input, {
    schema: VoidOrOkSchema,
    skipAuthRefresh: true,
  });
}

export function updateProfile(input: UpdateProfileInput): Promise<SessionUser> {
  return httpClient.patch('/me', input, {
    schema: SessionUserSchema,
  });
}
