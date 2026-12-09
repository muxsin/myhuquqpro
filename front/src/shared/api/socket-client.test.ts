import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAuthRefreshState } from './http-client';
import { createLiveSocket, isSocketAuthError, resolveSocketBaseUrl } from './socket-client';

type Listener = (...args: unknown[]) => void;

function createMockSocket() {
  const listeners = new Map<string, Listener[]>();
  const socket = {
    connected: false,
    on: vi.fn((event: string, fn: Listener) => {
      const list = listeners.get(event) ?? [];
      list.push(fn);
      listeners.set(event, list);
      return socket;
    }),
    connect: vi.fn(() => socket),
    disconnect: vi.fn(() => socket),
    removeAllListeners: vi.fn(() => {
      listeners.clear();
      return socket;
    }),
    emitEvent(event: string, ...args: unknown[]) {
      for (const fn of listeners.get(event) ?? []) {
        fn(...args);
      }
    },
  };
  return socket;
}

const { ioMock } = vi.hoisted(() => ({
  ioMock: vi.fn(),
}));

vi.mock('socket.io-client', () => ({
  io: ioMock,
}));

describe('shared/api/socket-client', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    ioMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves socket base URL from explicit socket URL, absolute API URL, or relative API URL', () => {
    expect(resolveSocketBaseUrl('https://ws.myhuquqpro.uz/custom', '/api')).toBe(
      'https://ws.myhuquqpro.uz',
    );
    expect(resolveSocketBaseUrl('', 'http://127.0.0.1:4000/api')).toBe('http://127.0.0.1:4000');
    expect(resolveSocketBaseUrl('', '/api')).toBeUndefined();
  });

  it('identifies auth socket errors by code or message', () => {
    const withCode = Object.assign(new Error('Denied'), { data: { code: 'UNAUTHORIZED' } });
    const withRateLimit = Object.assign(new Error('Too many'), {
      data: { code: 'TOO_MANY_CONNECTIONS' },
    });
    expect(isSocketAuthError(withCode)).toBe(true);
    expect(isSocketAuthError(new Error('Authentication required'))).toBe(true);
    expect(isSocketAuthError(withRateLimit)).toBe(false);
    expect(isSocketAuthError('not-an-error')).toBe(false);
  });

  it('connects on /socket.io with credentials and refreshes session once on auth connect_error', async () => {
    const mockSocket = createMockSocket();
    ioMock.mockReturnValue(mockSocket);

    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const onAuthError = vi.fn();
    const socket = await createLiveSocket({
      url: 'http://localhost:4000',
      onAuthError,
    });

    expect(ioMock).toHaveBeenCalledWith('http://localhost:4000', {
      path: '/socket.io',
      transports: ['websocket'],
      withCredentials: true,
      autoConnect: false,
    });

    const authError = Object.assign(new Error('Authentication required'), {
      data: { code: 'UNAUTHORIZED' },
    });
    mockSocket.emitEvent('connect_error', authError);

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/auth/refresh');
    await vi.waitFor(() => expect(mockSocket.connect).toHaveBeenCalledTimes(1));
    expect(onAuthError).not.toHaveBeenCalled();

    // A second auth connect_error without an intervening connect does not loop refresh.
    mockSocket.emitEvent('connect_error', authError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onAuthError).toHaveBeenCalledTimes(1);

    socket.disconnect();
  });

  it('calls onAuthError when refresh fails and skips refresh for non-auth errors', async () => {
    const mockSocket = createMockSocket();
    ioMock.mockReturnValue(mockSocket);

    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);

    const onAuthError = vi.fn();
    await createLiveSocket({ onAuthError });

    mockSocket.emitEvent('connect_error', new Error('xhr poll error'));
    expect(fetchMock).not.toHaveBeenCalled();

    const authError = Object.assign(new Error('Authentication required'), {
      data: { code: 'UNAUTHORIZED' },
    });
    mockSocket.emitEvent('connect_error', authError);

    await vi.waitFor(() => expect(onAuthError).toHaveBeenCalledTimes(1));
    expect(mockSocket.connect).not.toHaveBeenCalled();
  });
});
