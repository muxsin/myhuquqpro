import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import {
  beginLogout,
  clearLogout,
  GuestOnly,
  RequireAdmin,
  RequireAuth,
  sessionKeys,
} from './index';
import { createTestWrapper, sampleUser } from './session-test-utils';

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

describe('entities/session guards', () => {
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
    await waitFor(() => expect(resolveMe).toBeDefined());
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

    expect(
      await screen.findByRole('heading', { level: 1, name: uzMessages.auth.sessionLoadError }),
    ).toBeInTheDocument();

    shouldFail = false;
    await user.click(screen.getByRole('button', { name: uzMessages.common.retry }));
    expect(await screen.findByText('Recovered')).toBeInTheDocument();
  });

  it('RequireAdmin titles the session error with a level 1 heading', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'INTERNAL', message: 'Fail' } }), {
            status: 500,
          }),
        ),
      ),
    );

    const Wrapper = createTestWrapper(new QueryClient());
    render(
      <Wrapper>
        <RequireAdmin>
          <div>Admin Panel</div>
        </RequireAdmin>
      </Wrapper>,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: uzMessages.auth.sessionLoadError }),
    ).toBeInTheDocument();
  });

  it('RequireAdmin allows admin and shows the forbidden state to non-admin users', () => {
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

    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.auth.forbiddenTitle }),
    ).toBeInTheDocument();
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
});
