export {
  forgotPassword,
  getMe,
  googleLogin,
  login,
  logout,
  register,
  resetPassword,
  updateProfile,
  type GetMeOptions,
} from './api/session-api';
export {
  extractValidationFields,
  mapAuthApiError,
  type AuthErrorKey,
  type AuthTranslator,
  type AuthValidationKey,
  type MappedAuthError,
} from './lib/auth-errors';
export {
  ForgotPasswordInputSchema,
  GoogleLoginInputSchema,
  LoginInputSchema,
  RegisterInputSchema,
  ResetPasswordInputSchema,
  SessionRankSchema,
  SessionUserSchema,
  UpdateProfileInputSchema,
  UserRoleSchema,
  type ForgotPasswordInput,
  type GoogleLoginInput,
  type LoginInput,
  type RegisterInput,
  type ResetPasswordInput,
  type SessionRank,
  type SessionUser,
  type UpdateProfileInput,
  type UserRole,
} from './model/schemas';
export {
  AuthCookieHintProvider,
  useAuthCookieHint,
  type AuthCookieHintProviderProps,
} from './model/auth-cookie-hint';
export { beginLogout, clearLogout, isLoggingOutOnCurrentPath } from './model/logout-state';
export { sessionKeys, useSession } from './model/use-session';
export {
  GuestOnly,
  RequireAdmin,
  RequireAuth,
  type GuestOnlyProps,
  type RequireAdminProps,
  type RequireAuthProps,
} from './ui/guards';
