import { QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetAuthRefreshState } from '@/shared/api';
import {
  AuthCookieHintProvider,
  clearLogout,
  forgotPassword,
  getMe,
  googleLogin,
  login,
  logout,
  mapAuthApiError,
  register,
  RegisterInputSchema,
  resetPassword,
  sessionKeys,
  SessionUserSchema,
  updateProfile,
  UpdateProfileInputSchema,
  useSession,
  type AuthTranslator,
} from './index';
import { createTestWrapper, sampleUser } from './session-test-utils';

describe('entities/session', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    clearLogout();
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    clearLogout();
    window.history.replaceState({}, '', '/');
    vi.unstubAllGlobals();
  });

  it('validates SessionUserSchema and rejects malformed payloads', () => {
    expect(SessionUserSchema.parse(sampleUser)).toEqual(sampleUser);
    expect(SessionUserSchema.parse({ ...sampleUser, level: undefined }).level).toBeNull();
    expect(
      SessionUserSchema.parse({ ...sampleUser, level: { percent: 12, grade: 'not_ready' } }).level,
    ).toEqual({ percent: 12, grade: 'not_ready' });
    expect(() =>
      SessionUserSchema.parse({ ...sampleUser, level: { percent: 12, grade: 'D' } }),
    ).toThrow();
    expect(
      SessionUserSchema.parse({
        ...sampleUser,
        email: null,
        proUntil: '2026-12-31T00:00:00.000Z',
        bestPercent: null,
        bestGrade: null,
      }),
    ).toBeDefined();

    expect(
      SessionUserSchema.parse({
        ...sampleUser,
        name: '',
      }),
    ).toMatchObject({ name: '' });

    expect(() =>
      RegisterInputSchema.parse({
        name: 'A',
        email: 'a@b.uz',
        password: 'secret123',
        locale: 'uz',
      }),
    ).toThrow();
    expect(() => UpdateProfileInputSchema.parse({ name: ' ' })).toThrow();

    expect(() =>
      SessionUserSchema.parse({
        ...sampleUser,
        role: 'superadmin',
      }),
    ).toThrow();

    expect(() =>
      SessionUserSchema.parse({
        ...sampleUser,
        rank: {
          ...sampleUser.rank,
          key: 'unknown_rank',
        },
      }),
    ).toThrow();
  });

  it('calls auth and profile endpoints via httpClient', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (
        url.endsWith('/auth/logout') ||
        url.endsWith('/auth/password/forgot') ||
        url.endsWith('/auth/password/reset')
      ) {
        return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify(sampleUser), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(getMe()).resolves.toEqual(sampleUser);
    await expect(login({ email: 'ali@example.uz', password: 'secret123' })).resolves.toEqual(
      sampleUser,
    );
    await expect(
      register({
        name: 'Ali Valiyev',
        email: 'ali@example.uz',
        password: 'secret123',
        locale: 'uz',
      }),
    ).resolves.toEqual(sampleUser);
    await expect(googleLogin({ credential: 'id-token' })).resolves.toEqual(sampleUser);
    await expect(updateProfile({ name: 'Ali Valiyev', locale: 'ru' })).resolves.toEqual(sampleUser);
    await expect(logout()).resolves.toBeUndefined();
    await expect(forgotPassword({ email: 'ali@example.uz' })).resolves.toBeUndefined();
    await expect(
      resetPassword({ token: 'tok', password: 'newpassword1' }),
    ).resolves.toBeUndefined();

    const calledUrls = fetchMock.mock.calls.map((call) => call[0] as string);
    expect(calledUrls.some((u) => u.endsWith('/auth/me'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/auth/login'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/auth/register'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/auth/google'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/me'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/auth/logout'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/auth/password/forgot'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/auth/password/reset'))).toBe(true);
  });

  it('useSession treats 401 as null user and surfaces 500 errors without retrying', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/auth/refresh')) {
        return Promise.resolve(new Response(null, { status: 401 }));
      }
      return Promise.resolve(
        new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'No session' } }), {
          status: 401,
        }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useSession(), { wrapper: createTestWrapper(client) });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.user).toBeNull();
    expect(client.getQueryData(sessionKeys.me())).toBeNull();

    const errorClient = new QueryClient({ defaultOptions: { queries: { retry: true } } });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { code: 'INTERNAL', message: 'Boom' } }), {
          status: 500,
        }),
      ),
    );

    const { result: errResult } = renderHook(() => useSession(), {
      wrapper: createTestWrapper(errorClient),
    });

    await waitFor(() => expect(errResult.current.isError).toBe(true));
    expect(errResult.current.error).toBeInstanceOf(ApiError);
  });

  it('useSession skips /auth/me when hasAuthCookie is false, reacts to setQueryData, and refetches on invalidateQueries', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(
          new Response(JSON.stringify({ ...sampleUser, coins: 250 }), { status: 200 }),
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const BaseWrapper = createTestWrapper(client);
    const GuestWrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
      <BaseWrapper>
        <AuthCookieHintProvider hasAuthCookie={false}>{children}</AuthCookieHintProvider>
      </BaseWrapper>
    );

    const { result } = renderHook(() => useSession(), { wrapper: GuestWrapper });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.user).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    act(() => {
      client.setQueryData(sessionKeys.me(), sampleUser);
    });

    await waitFor(() => expect(result.current.user).toEqual(sampleUser));
    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => {
      await client.invalidateQueries({ queryKey: sessionKeys.me() });
    });

    await waitFor(() => expect(result.current.user?.coins).toBe(250));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('mapAuthApiError routes 401/UNAUTHORIZED by context and maps 503 googleUnavailable', () => {
    const t: AuthTranslator = (key) => key;
    const unauthorized = new ApiError({
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Unauthorized',
    });

    expect(mapAuthApiError(unauthorized, t, [], { context: 'login' }).formError).toBe(
      'errors.invalidCredentials',
    );
    expect(mapAuthApiError(unauthorized, t, [], { context: 'google' }).formError).toBe(
      'errors.googleFailed',
    );
    expect(mapAuthApiError(unauthorized, t, []).formError).toBe('errors.generic');

    const unavailable = new ApiError({
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'Service unavailable',
    });
    expect(mapAuthApiError(unavailable, t, [], { context: 'google' }).formError).toBe(
      'errors.googleUnavailable',
    );
  });
});
