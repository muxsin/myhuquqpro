import type { AuthUser } from '../../core/auth/active-user.js';
import type { GoogleUser, GoogleVerifier } from '../../core/auth/google.js';
import { hashPassword, verifyPassword } from '../../core/auth/password.js';
import {
  issueRefreshToken,
  revokeAllUserSessions,
  revokeRefreshFamilyByToken,
  rotateRefreshToken,
} from '../../core/auth/refresh.js';
import { loadSessionUser, toSessionUser } from '../../core/auth/session-user.js';
import type { SessionUser } from '../../core/auth/session-user.js';
import { generateOpaqueToken, hashToken, signAccessToken } from '../../core/auth/tokens.js';
import { writeAudit } from '../../core/audit/write-audit.js';
import { DEFAULT_LOCALE, PASSWORD_RESET_TTL_MINUTES } from '../../core/config/constants.js';
import type { Env } from '../../core/config/env.js';
import { PG_ERROR, isPgError } from '../../core/db/errors.js';
import { withTx } from '../../core/db/tx.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Mailer } from '../../core/mail/mailer.js';
import {
  consumePasswordReset,
  createPasswordReset,
  findLiveUserByEmail,
  findLiveUserByGoogleSub,
  insertAuthUser,
  invalidateUnusedPasswordResets,
  linkUserGoogleSub,
  updateActiveUserPassword,
} from './auth.repository.js';
import type {
  ForgotPasswordBody,
  GoogleBody,
  LoginBody,
  RegisterBody,
  ResetPasswordBody,
} from './auth.schema.js';

export { toSessionUser };

export type RequestMeta = {
  ip: string | null;
  userAgent: string | null;
};

export type AuthTokensResult = {
  accessToken: string;
  refreshToken: string;
};

export type AuthSessionResult = AuthTokensResult & {
  user: SessionUser;
};

export type AuthServiceDeps = {
  db: RootDatabase;
  env: Pick<
    Env,
    'JWT_ACCESS_SECRET' | 'ACCESS_TOKEN_TTL_MINUTES' | 'REFRESH_TOKEN_TTL_DAYS' | 'APP_URL'
  >;
  googleVerifier: GoogleVerifier;
  mailer: Mailer;
  logger: Logger;
  now?: (() => Date) | undefined;
};

export type AuthService = {
  register(input: RegisterBody, meta: RequestMeta): Promise<AuthSessionResult>;
  login(input: LoginBody, meta: RequestMeta): Promise<AuthSessionResult>;
  google(input: GoogleBody, meta: RequestMeta): Promise<AuthSessionResult>;
  refresh(refreshToken: string | undefined, meta: RequestMeta): Promise<AuthTokensResult>;
  logout(
    input: { refreshToken?: string | undefined; actorId?: string | undefined },
    meta: Pick<RequestMeta, 'ip'>,
  ): Promise<void>;
  forgotPassword(input: ForgotPasswordBody): Promise<void>;
  resetPassword(input: ResetPasswordBody, meta: Pick<RequestMeta, 'ip'>): Promise<void>;
};

const DUMMY_ARGON2ID_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQxMjM0NTY3OA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

function deriveGoogleName(googleUser: GoogleUser): string {
  const candidate =
    [googleUser.name, googleUser.email.split('@')[0], 'User']
      .map((part) => part?.trim() ?? '')
      .find((part) => part.length > 0) ?? 'User';
  const trimmed = candidate.slice(0, 60).trim();
  return trimmed.length > 0 ? trimmed : 'User';
}

function buildResetUrl(appUrl: string, locale: string, rawToken: string): string {
  const prefix = locale === 'ru' || locale === 'en' ? `/${locale}` : '';
  return `${appUrl}${prefix}/parol-tiklash?token=${encodeURIComponent(rawToken)}`;
}

export function createAuthService(deps: AuthServiceDeps): AuthService {
  const now = deps.now ?? (() => new Date());

  async function signUserAccessToken(user: Pick<AuthUser, 'id' | 'role'>, currentTime: Date) {
    return signAccessToken(
      { sub: user.id, role: user.role },
      {
        secret: deps.env.JWT_ACCESS_SECRET,
        ttlMinutes: deps.env.ACCESS_TOKEN_TTL_MINUTES,
        now: currentTime,
      },
    );
  }

  return {
    register: async (input, meta) => {
      const passwordHash = await hashPassword(input.password);
      const currentTime = now();

      try {
        const result = await withTx(deps.db, async (tx) => {
          const user = await insertAuthUser(tx, {
            email: input.email,
            name: input.name,
            passwordHash,
            googleSub: null,
            locale: input.locale ?? DEFAULT_LOCALE,
          });
          const refresh = await issueRefreshToken(tx, {
            userId: user.id,
            ttlDays: deps.env.REFRESH_TOKEN_TTL_DAYS,
            ip: meta.ip,
            userAgent: meta.userAgent,
            now: currentTime,
          });
          await writeAudit(tx, {
            actorId: user.id,
            action: 'auth.register',
            entity: 'user',
            entityId: user.id,
            after: { method: 'email' },
            ip: meta.ip,
          });
          return { user, refreshToken: refresh.token };
        });

        const accessToken = await signUserAccessToken(result.user, currentTime);
        return {
          user: toSessionUser(result.user, null),
          accessToken,
          refreshToken: result.refreshToken,
        };
      } catch (error) {
        if (isPgError(error, PG_ERROR.uniqueViolation)) {
          throw new AppError('CONFLICT', 'An account with this email already exists');
        }
        throw error;
      }
    },

    login: async (input, meta) => {
      const currentTime = now();
      const found = await findLiveUserByEmail(deps.db, input.email);

      let passwordValid = false;
      if (found?.passwordHash) {
        passwordValid = await verifyPassword(found.passwordHash, input.password);
      } else {
        await verifyPassword(DUMMY_ARGON2ID_HASH, input.password);
      }

      if (!found || Boolean(found.blockedAt) || !passwordValid) {
        const reason = !found
          ? 'unknown_email'
          : found.blockedAt !== null
            ? 'blocked'
            : !found.passwordHash
              ? 'no_password'
              : 'invalid_password';
        await withTx(deps.db, (tx) =>
          writeAudit(tx, {
            actorId: found?.id ?? null,
            action: 'auth.login_failed',
            entity: 'auth',
            entityId: found?.id ?? null,
            after: { reason },
            ip: meta.ip,
          }),
        );
        throw new AppError('UNAUTHORIZED', 'Invalid email or password');
      }

      const refresh = await withTx(deps.db, async (tx) => {
        const issued = await issueRefreshToken(tx, {
          userId: found.id,
          ttlDays: deps.env.REFRESH_TOKEN_TTL_DAYS,
          ip: meta.ip,
          userAgent: meta.userAgent,
          now: currentTime,
        });
        await writeAudit(tx, {
          actorId: found.id,
          action: 'auth.login',
          entity: 'user',
          entityId: found.id,
          after: { method: 'email' },
          ip: meta.ip,
        });
        return issued;
      });

      const accessToken = await signUserAccessToken(found, currentTime);
      return {
        user: await loadSessionUser(deps.db, found),
        accessToken,
        refreshToken: refresh.token,
      };
    },

    google: async (input, meta) => {
      const currentTime = now();
      const googleUser = await deps.googleVerifier.verifyIdToken(input.credential, currentTime);

      const attemptLogin = () =>
        withTx(deps.db, async (tx) => {
          const bySub = await findLiveUserByGoogleSub(tx, googleUser.sub);
          if (bySub) {
            if (bySub.blockedAt !== null) {
              await writeAudit(tx, {
                actorId: bySub.id,
                action: 'auth.login_failed',
                entity: 'auth',
                entityId: bySub.id,
                after: { method: 'google', reason: 'blocked' },
                ip: meta.ip,
              });
              return { status: 'blocked' as const };
            }
            const refresh = await issueRefreshToken(tx, {
              userId: bySub.id,
              ttlDays: deps.env.REFRESH_TOKEN_TTL_DAYS,
              ip: meta.ip,
              userAgent: meta.userAgent,
              now: currentTime,
            });
            await writeAudit(tx, {
              actorId: bySub.id,
              action: 'auth.login',
              entity: 'user',
              entityId: bySub.id,
              after: { method: 'google' },
              ip: meta.ip,
            });
            return { status: 'ok' as const, user: bySub, refreshToken: refresh.token };
          }

          const byEmail = await findLiveUserByEmail(tx, googleUser.email);
          if (byEmail) {
            if (byEmail.blockedAt !== null) {
              await writeAudit(tx, {
                actorId: byEmail.id,
                action: 'auth.login_failed',
                entity: 'auth',
                entityId: byEmail.id,
                after: { method: 'google', reason: 'blocked' },
                ip: meta.ip,
              });
              return { status: 'blocked' as const };
            }
            if (byEmail.googleSub !== null && byEmail.googleSub !== googleUser.sub) {
              return { status: 'conflict' as const };
            }

            let activeUser: AuthUser = byEmail;
            if (byEmail.googleSub === null) {
              await invalidateUnusedPasswordResets(tx, byEmail.id, currentTime);
              const linked = await linkUserGoogleSub(tx, byEmail.id, googleUser.sub);
              if (linked) {
                await revokeAllUserSessions(tx, linked.id, currentTime);
                await writeAudit(tx, {
                  actorId: linked.id,
                  action: 'auth.google_link',
                  entity: 'user',
                  entityId: linked.id,
                  after: { method: 'google' },
                  ip: meta.ip,
                });
                activeUser = linked;
              } else {
                const refetched = await findLiveUserByEmail(tx, googleUser.email);
                if (!refetched || Boolean(refetched.blockedAt)) {
                  if (refetched) {
                    await writeAudit(tx, {
                      actorId: refetched.id,
                      action: 'auth.login_failed',
                      entity: 'auth',
                      entityId: refetched.id,
                      after: { method: 'google', reason: 'blocked' },
                      ip: meta.ip,
                    });
                  }
                  return { status: 'blocked' as const };
                }
                if (refetched.googleSub !== googleUser.sub) {
                  return { status: 'conflict' as const };
                }
                activeUser = refetched;
              }
            }

            const refresh = await issueRefreshToken(tx, {
              userId: activeUser.id,
              ttlDays: deps.env.REFRESH_TOKEN_TTL_DAYS,
              ip: meta.ip,
              userAgent: meta.userAgent,
              now: currentTime,
            });
            await writeAudit(tx, {
              actorId: activeUser.id,
              action: 'auth.login',
              entity: 'user',
              entityId: activeUser.id,
              after: { method: 'google' },
              ip: meta.ip,
            });
            return { status: 'ok' as const, user: activeUser, refreshToken: refresh.token };
          }

          const created = await insertAuthUser(tx, {
            email: googleUser.email,
            name: deriveGoogleName(googleUser),
            passwordHash: null,
            googleSub: googleUser.sub,
            locale: DEFAULT_LOCALE,
          });
          const refresh = await issueRefreshToken(tx, {
            userId: created.id,
            ttlDays: deps.env.REFRESH_TOKEN_TTL_DAYS,
            ip: meta.ip,
            userAgent: meta.userAgent,
            now: currentTime,
          });
          await writeAudit(tx, {
            actorId: created.id,
            action: 'auth.login',
            entity: 'user',
            entityId: created.id,
            after: { method: 'google' },
            ip: meta.ip,
          });
          return { status: 'ok' as const, user: created, refreshToken: refresh.token };
        });

      let outcome;
      try {
        outcome = await attemptLogin();
      } catch (error) {
        if (!isPgError(error, PG_ERROR.uniqueViolation)) throw error;
        outcome = await attemptLogin();
      }

      if (outcome.status === 'blocked') {
        throw new AppError('UNAUTHORIZED', 'Authentication failed');
      }
      if (outcome.status === 'conflict') {
        throw new AppError('CONFLICT', 'Email is already linked to another Google account');
      }

      const accessToken = await signUserAccessToken(outcome.user, currentTime);
      return {
        user: await loadSessionUser(deps.db, outcome.user),
        accessToken,
        refreshToken: outcome.refreshToken,
      };
    },

    refresh: async (refreshTokenCookie, meta) => {
      if (!refreshTokenCookie) {
        throw new AppError('UNAUTHORIZED', 'Invalid or expired refresh token');
      }
      const currentTime = now();
      const rotated = await rotateRefreshToken(deps.db, {
        token: refreshTokenCookie,
        ttlDays: deps.env.REFRESH_TOKEN_TTL_DAYS,
        ip: meta.ip,
        userAgent: meta.userAgent,
        now: currentTime,
        onReuse: ({ userId, familyId }) => {
          deps.logger.warn({ userId, familyId }, 'refresh token reuse detected');
        },
      });
      const accessToken = await signUserAccessToken(rotated.user, currentTime);
      return { accessToken, refreshToken: rotated.token };
    },

    logout: async (input, meta) => {
      if (!input.refreshToken && !input.actorId) return;
      const currentTime = now();
      await withTx(deps.db, async (tx) => {
        const revoked = input.refreshToken
          ? await revokeRefreshFamilyByToken(tx, input.refreshToken, currentTime)
          : null;
        const actorId = input.actorId ?? revoked?.userId;
        if (actorId) {
          await writeAudit(tx, {
            actorId,
            action: 'auth.logout',
            entity: 'user',
            entityId: actorId,
            ip: meta.ip,
          });
        }
      });
    },

    forgotPassword: async (input) => {
      const currentTime = now();
      const user = await findLiveUserByEmail(deps.db, input.email);
      if (!user || Boolean(user.blockedAt)) return;

      const rawToken = generateOpaqueToken();
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(currentTime.getTime() + PASSWORD_RESET_TTL_MINUTES * 60_000);

      await withTx(deps.db, async (tx) => {
        await invalidateUnusedPasswordResets(tx, user.id, currentTime);
        await createPasswordReset(tx, { userId: user.id, tokenHash, expiresAt });
      });

      const resetUrl = buildResetUrl(deps.env.APP_URL, user.locale, rawToken);
      void deps.mailer
        .sendPasswordReset({
          to: input.email,
          locale: user.locale,
          resetUrl,
          ttlMinutes: PASSWORD_RESET_TTL_MINUTES,
        })
        .catch((error: unknown) => {
          deps.logger.error({ err: error }, 'password reset email failed');
        });
    },

    resetPassword: async (input, meta) => {
      const newPasswordHash = await hashPassword(input.password);
      const tokenHash = hashToken(input.token);
      const currentTime = now();

      await withTx(deps.db, async (tx) => {
        const consumed = await consumePasswordReset(tx, tokenHash, currentTime);
        if (!consumed) {
          throw new AppError('VALIDATION_ERROR', 'Invalid or expired reset token');
        }
        const updatedUser = await updateActiveUserPassword(tx, consumed.userId, newPasswordHash);
        if (!updatedUser) {
          throw new AppError('VALIDATION_ERROR', 'Invalid or expired reset token');
        }
        await revokeAllUserSessions(tx, updatedUser.id, currentTime);
        await writeAudit(tx, {
          actorId: updatedUser.id,
          action: 'auth.password_reset',
          entity: 'user',
          entityId: updatedUser.id,
          ip: meta.ip,
        });
      });
    },
  };
}
