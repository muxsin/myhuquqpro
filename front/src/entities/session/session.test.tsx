import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import {
  beginLogout,
  clearLogout,
  forgotPassword,
  getMe,
  googleLogin,
  GuestOnly,
  login,
  logout,
  mapAuthApiError,
  register,
  RegisterInputSchema,
  RequireAdmin,
  RequireAuth,
  resetPassword,
  sessionKeys,
  SessionUserSchema,
  updateProfile,
  UpdateProfileInputSchema,
  useSession,
  type AuthTranslator,
  type SessionUser,
} from './index';

const { replaceMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ replace: replaceMock }),
  };
});

const sampleUser: SessionUser = {
  id: 'u-1',
  email: 'ali@example.uz',
  name: 'Ali Valiyev',
  role: 'user',
  isOwner: false,
  locale: 'uz',
  proUntil: null,
  coins: 120,
  xp: 250,
  rank: {
    key: 'stajyor',
    label: 'Stajyor',
    icon: 'notebook-pen',
    minXp: 200,
    nextMinXp: 500,
    nextLabel: 'Huquqshunos',
  },
  attemptsCount: 4,
  bestPercent: 85,
  bestGrade: 'A',
};

function createTestWrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </NextIntlClientProvider>
    );
  };
}

describe('entities/session', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    clearLogout();
    window.history.replaceState({}, '', '/');
    replaceMock.mockReset();
  });

  afterEach(() => {
    clearLogout();
    window.history.replaceState({}, '', '/');
    vi.unstubAllGlobals();
  });

  it('validates SessionUserSchema and rejects malformed payloads', () => {
    expect(SessionUserSchema.parse(sampleUser)).toEqual(sampleUser);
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

  it('RequireAuth renders skeleton while loading, redirects guests, and renders children for users', async () => {
    let resolveMe: ((value: Response) => void) | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveMe = resolve;
          }),
      ),
    );

    const loadingClient = new QueryClient();
    const Wrapper = createTestWrapper(loadingClient);
    render(
      <Wrapper>
        <RequireAuth>
          <div>Protected</div>
        </RequireAuth>
      </Wrapper>,
    );

    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();
    resolveMe?.(new Response(JSON.stringify(sampleUser), { status: 200 }));
    expect(await screen.findByText('Protected')).toBeInTheDocument();

    const guestClient = new QueryClient();
    guestClient.setQueryData(sessionKeys.me(), null);
    const GuestWrapper = createTestWrapper(guestClient);
    render(
      <GuestWrapper>
        <RequireAuth>
          <div>Hidden</div>
        </RequireAuth>
      </GuestWrapper>,
    );

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/kirish'));
    expect(screen.queryByText('Hidden')).not.toBeInTheDocument();
  });

  it('RequireAuth shows ErrorState with retry when session request fails', async () => {
    const user = userEvent.setup();
    let shouldFail = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        if (shouldFail) {
          return Promise.resolve(
            new Response(JSON.stringify({ error: { code: 'INTERNAL', message: 'Fail' } }), {
              status: 500,
            }),
          );
        }
        return Promise.resolve(new Response(JSON.stringify(sampleUser), { status: 200 }));
      }),
    );

    const client = new QueryClient();
    const Wrapper = createTestWrapper(client);
    render(
      <Wrapper>
        <RequireAuth>
          <div>Recovered</div>
        </RequireAuth>
      </Wrapper>,
    );

    expect(await screen.findByText(uzMessages.auth.sessionLoadError)).toBeInTheDocument();

    shouldFail = false;
    await user.click(screen.getByRole('button', { name: uzMessages.common.retry }));
    expect(await screen.findByText('Recovered')).toBeInTheDocument();
  });

  it('RequireAdmin allows admin and redirects non-admin users', async () => {
    const userClient = new QueryClient();
    userClient.setQueryData(sessionKeys.me(), sampleUser);
    const UserWrapper = createTestWrapper(userClient);
    render(
      <UserWrapper>
        <RequireAdmin>
          <div>Admin Panel</div>
        </RequireAdmin>
      </UserWrapper>,
    );

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/'));
    expect(screen.queryByText('Admin Panel')).not.toBeInTheDocument();

    const adminClient = new QueryClient();
    adminClient.setQueryData(sessionKeys.me(), { ...sampleUser, role: 'admin' });
    const AdminWrapper = createTestWrapper(adminClient);
    render(
      <AdminWrapper>
        <RequireAdmin>
          <div>Admin Panel</div>
        </RequireAdmin>
      </AdminWrapper>,
    );

    expect(screen.getByText('Admin Panel')).toBeInTheDocument();
  });

  it('GuestOnly renders children for guests and redirects signed-in users', async () => {
    const guestClient = new QueryClient();
    guestClient.setQueryData(sessionKeys.me(), null);
    const GuestWrapper = createTestWrapper(guestClient);
    render(
      <GuestWrapper>
        <GuestOnly>
          <div>Guest Form</div>
        </GuestOnly>
      </GuestWrapper>,
    );
    expect(screen.getByText('Guest Form')).toBeInTheDocument();

    const authClient = new QueryClient();
    authClient.setQueryData(sessionKeys.me(), sampleUser);
    const AuthWrapper = createTestWrapper(authClient);
    render(
      <AuthWrapper>
        <GuestOnly>
          <div>Should Hide</div>
        </GuestOnly>
      </AuthWrapper>,
    );

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/profil'));
    expect(screen.queryByText('Should Hide')).not.toBeInTheDocument();
  });

  it('RequireAuth suppresses login redirect during logout on the same path and resumes on another path', async () => {
    window.history.replaceState({}, '', '/profil');
    beginLogout('/profil');

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    const Wrapper = createTestWrapper(client);

    const { unmount } = render(
      <Wrapper>
        <RequireAuth>
          <div>Profile</div>
        </RequireAuth>
      </Wrapper>,
    );

    expect(replaceMock).not.toHaveBeenCalled();
    unmount();

    beginLogout('/');
    window.history.replaceState({}, '', '/profil');
    render(
      <Wrapper>
        <RequireAuth>
          <div>Profile</div>
        </RequireAuth>
      </Wrapper>,
    );

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/kirish'));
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
