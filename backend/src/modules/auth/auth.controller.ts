import type { Request, RequestHandler } from 'express';
import { clearAuthCookies, readCookie, setAuthCookies } from '../../core/auth/cookies.js';
import type { AuthCookieConfig } from '../../core/auth/cookies.js';
import { REFRESH_COOKIE_NAME } from '../../core/config/constants.js';
import type {
  ForgotPasswordBody,
  GoogleBody,
  LoginBody,
  RegisterBody,
  ResetPasswordBody,
} from './auth.schema.js';
import type { AuthService, RequestMeta } from './auth.service.js';

export type AuthController = {
  register: RequestHandler;
  login: RequestHandler;
  google: RequestHandler;
  refresh: RequestHandler;
  logout: RequestHandler;
  forgotPassword: RequestHandler;
  resetPassword: RequestHandler;
};

export type AuthControllerDeps = {
  service: AuthService;
  cookieConfig: AuthCookieConfig;
  onLoginSuccess?: ((req: Request, email: string) => Promise<void>) | undefined;
};

function requestMeta(req: Request): RequestMeta {
  return {
    ip: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

export function createAuthController({
  service,
  cookieConfig,
  onLoginSuccess,
}: AuthControllerDeps): AuthController {
  return {
    register: async (req, res) => {
      const result = await service.register(req.body as RegisterBody, requestMeta(req));
      setAuthCookies(
        res,
        { accessToken: result.accessToken, refreshToken: result.refreshToken },
        cookieConfig,
      );
      res.status(201).json(result.user);
    },

    login: async (req, res) => {
      const body = req.body as LoginBody;
      const result = await service.login(body, requestMeta(req));
      await onLoginSuccess?.(req, body.email);
      setAuthCookies(
        res,
        { accessToken: result.accessToken, refreshToken: result.refreshToken },
        cookieConfig,
      );
      res.status(200).json(result.user);
    },

    google: async (req, res) => {
      const result = await service.google(req.body as GoogleBody, requestMeta(req));
      setAuthCookies(
        res,
        { accessToken: result.accessToken, refreshToken: result.refreshToken },
        cookieConfig,
      );
      res.status(200).json(result.user);
    },

    refresh: async (req, res) => {
      try {
        const tokens = await service.refresh(
          readCookie(req, REFRESH_COOKIE_NAME),
          requestMeta(req),
        );
        setAuthCookies(res, tokens, cookieConfig);
        res.status(200).json({ ok: true });
      } catch (error) {
        clearAuthCookies(res, { cookieSecure: cookieConfig.cookieSecure });
        throw error;
      }
    },

    logout: async (req, res) => {
      await service.logout(
        {
          refreshToken: readCookie(req, REFRESH_COOKIE_NAME),
          actorId: req.user?.id,
        },
        { ip: req.ip ?? null },
      );
      clearAuthCookies(res, { cookieSecure: cookieConfig.cookieSecure });
      res.status(200).json({ ok: true });
    },

    forgotPassword: async (req, res) => {
      await service.forgotPassword(req.body as ForgotPasswordBody);
      res.status(200).json({ ok: true });
    },

    resetPassword: async (req, res) => {
      await service.resetPassword(req.body as ResetPasswordBody, { ip: req.ip ?? null });
      clearAuthCookies(res, { cookieSecure: cookieConfig.cookieSecure });
      res.status(200).json({ ok: true });
    },
  };
}
