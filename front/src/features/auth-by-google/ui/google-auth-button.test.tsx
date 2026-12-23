import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys } from '@/entities/attempt';
import { certificateKeys } from '@/entities/certificate';
import { courseKeys } from '@/entities/course-progress';
import { sessionKeys, type SessionUser } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { GoogleAuthButton } from './google-auth-button';

const { replaceMock, scriptCallbacks } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  scriptCallbacks: {
    onLoad: undefined as (() => void) | undefined,
    onError: undefined as (() => void) | undefined,
  },
}));

vi.mock('next/script', () => ({
  default: ({
    src,
    onLoad,
    onError,
  }: {
    src?: string;
    onLoad?: () => void;
    onError?: () => void;
  }) => {
    scriptCallbacks.onLoad = onLoad;
    scriptCallbacks.onError = onError;
    return <script data-testid="gis-script" data-src={src} />;
  },
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ replace: replaceMock }),
  };
});

const googleUser: SessionUser = {
  id: 'u-3',
  email: 'sardor@example.uz',
  name: 'Sardorbek Tursunov',
  role: 'user',
  isOwner: false,
  locale: 'uz',
  proUntil: null,
  coins: 0,
  xp: 0,
  rank: {
    key: 'talaba',
    label: 'Talaba',
    icon: 'graduation-cap',
    minXp: 0,
    nextMinXp: 200,
    nextLabel: 'Stajyor',
  },
  attemptsCount: 0,
  bestPercent: null,
  bestGrade: null,
  level: null,
};

function renderGoogleButton(client: QueryClient, clientId?: string) {
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <GoogleAuthButton clientId={clientId} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('GoogleAuthButton', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    replaceMock.mockReset();
    scriptCallbacks.onLoad = undefined;
    scriptCallbacks.onError = undefined;
    delete window.google;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete window.google;
  });

  it('renders nothing when clientId is unset', () => {
    const { container } = renderGoogleButton(new QueryClient(), '');
    expect(container).toBeEmptyDOMElement();
  });

  it('initializes Google Identity Services, posts credential to /auth/google, and redirects', async () => {
    let credentialCallback: ((res: { credential?: string }) => void) | undefined;
    const renderButtonMock = vi.fn();

    window.google = {
      accounts: {
        id: {
          initialize: vi.fn((config) => {
            credentialCallback = config.callback;
          }),
          renderButton: renderButtonMock,
        },
      },
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(googleUser), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient();
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');
    renderGoogleButton(client, 'test-google-client-id');

    expect(renderButtonMock).toHaveBeenCalledOnce();
    expect(credentialCallback).toBeDefined();

    await act(async () => {
      credentialCallback?.({ credential: 'google-id-token-123' });
    });

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/profil'));
    expect(client.getQueryData(sessionKeys.me())).toEqual(googleUser);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: courseKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: certificateKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: attemptKeys.all });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/auth/google');
    expect(JSON.parse(String(init.body))).toEqual({ credential: 'google-id-token-123' });
  });

  it('shows translated error when Google login API rejects the token', async () => {
    let credentialCallback: ((res: { credential?: string }) => void) | undefined;

    window.google = {
      accounts: {
        id: {
          initialize: vi.fn((config) => {
            credentialCallback = config.callback;
          }),
          renderButton: vi.fn(),
        },
      },
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              error: { code: 'GOOGLE_EMAIL_UNVERIFIED', message: 'Email not verified' },
            }),
            { status: 401 },
          ),
        ),
      ),
    );

    renderGoogleButton(new QueryClient(), 'test-google-client-id');

    await act(async () => {
      credentialCallback?.({ credential: 'bad-token' });
    });

    expect(await screen.findByText(uzMessages.auth.errors.googleFailed)).toBeInTheDocument();
  });

  it('shows unavailable message when the GIS script fails to load', async () => {
    renderGoogleButton(new QueryClient(), 'test-google-client-id');

    await act(async () => {
      scriptCallbacks.onError?.();
    });

    expect(await screen.findByText(uzMessages.auth.errors.googleUnavailable)).toBeInTheDocument();
  });
});
