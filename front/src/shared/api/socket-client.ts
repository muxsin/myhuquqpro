import type { Socket } from 'socket.io-client';
import { API_BASE_URL, SOCKET_URL } from '@/shared/config';
import { refreshAuthSession } from './http-client';

export const SOCKET_IO_PATH = '/socket.io';

export type LiveSocketOptions = Readonly<{
  url?: string | undefined;
  autoConnect?: boolean | undefined;
  onAuthError?: ((error: Error) => void) | undefined;
}>;

export function resolveSocketBaseUrl(
  explicitUrl: string | undefined = SOCKET_URL,
  apiBaseUrl: string = API_BASE_URL,
): string | undefined {
  const trimmedExplicit = explicitUrl.trim();
  if (trimmedExplicit.length > 0) {
    try {
      return new URL(trimmedExplicit).origin;
    } catch {
      return trimmedExplicit;
    }
  }

  try {
    const parsedApi = new URL(apiBaseUrl);
    if (parsedApi.protocol === 'http:' || parsedApi.protocol === 'https:') {
      return parsedApi.origin;
    }
  } catch {
    // Relative API URL: fall back to same-origin /socket.io.
  }

  return undefined;
}

export function isSocketAuthError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const errorData = (error as Error & { data?: unknown }).data;
  if (typeof errorData === 'object' && errorData !== null && 'code' in errorData) {
    return (errorData as { code?: unknown }).code === 'UNAUTHORIZED';
  }
  const normalized = error.message.toLowerCase();
  return normalized.includes('authentication required') || normalized.includes('unauthorized');
}

export async function createLiveSocket(options: LiveSocketOptions = {}): Promise<Socket> {
  const { io } = await import('socket.io-client');
  const targetUrl = resolveSocketBaseUrl(options.url);
  const socketOptions = {
    path: SOCKET_IO_PATH,
    transports: ['websocket'],
    withCredentials: true,
    autoConnect: options.autoConnect ?? false,
  };

  const socket = targetUrl ? io(targetUrl, socketOptions) : io(socketOptions);

  let attemptedRefresh = false;
  let refreshing = false;
  let closedByCaller = false;

  const originalDisconnect = socket.disconnect.bind(socket);
  socket.disconnect = (() => {
    closedByCaller = true;
    return originalDisconnect();
  }) as typeof socket.disconnect;

  socket.on('connect', () => {
    attemptedRefresh = false;
  });

  socket.on('connect_error', (error: Error) => {
    if (!isSocketAuthError(error)) {
      return;
    }
    if (attemptedRefresh || refreshing || closedByCaller) {
      if (!refreshing && !closedByCaller) {
        options.onAuthError?.(error);
      }
      return;
    }

    attemptedRefresh = true;
    refreshing = true;
    void refreshAuthSession()
      .then((refreshed) => {
        refreshing = false;
        if (closedByCaller) {
          return;
        }
        if (refreshed) {
          socket.connect();
        } else {
          options.onAuthError?.(error);
        }
      })
      .catch(() => {
        refreshing = false;
        if (!closedByCaller) {
          options.onAuthError?.(error);
        }
      });
  });

  return socket;
}
