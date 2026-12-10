import { useQueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { sessionKeys, useAuthCookieHint } from '@/entities/session';
import { toastError, toastSuccess } from '@/shared/lib';
import { QueryProvider } from './query-provider';

const { successMock, errorMock } = vi.hoisted(() => ({
  successMock: vi.fn(),
  errorMock: vi.fn(),
}));

vi.mock('@/shared/ui/toaster', () => ({
  Toaster: () => <div data-testid="toaster" />,
}));

vi.mock('sonner', () => ({
  toast: {
    success: successMock,
    error: errorMock,
  },
}));

function Probe() {
  const client = useQueryClient();
  const hasHint = useAuthCookieHint();
  const seeded = client.getQueryData(sessionKeys.me());

  return (
    <div
      data-testid="probe"
      data-hint={String(hasHint)}
      data-seeded={seeded === undefined ? 'undefined' : JSON.stringify(seeded)}
    />
  );
}

describe('QueryProvider', () => {
  it('seeds sessionKeys.me() to null and defers Toaster mount when hasAuthCookie is false, mounting on pointerdown', async () => {
    render(
      <QueryProvider hasAuthCookie={false}>
        <Probe />
      </QueryProvider>,
    );

    const probe = screen.getByTestId('probe');
    expect(probe).toHaveAttribute('data-hint', 'false');
    expect(probe).toHaveAttribute('data-seeded', 'null');
    expect(screen.queryByTestId('toaster')).not.toBeInTheDocument();

    fireEvent.pointerDown(window);
    expect(await screen.findByTestId('toaster')).toBeInTheDocument();
  });

  it('mounts deferred Toaster before emitting queued toastSuccess or toastError', async () => {
    successMock.mockReset();
    errorMock.mockReset();

    const first = render(
      <QueryProvider hasAuthCookie={false}>
        <Probe />
      </QueryProvider>,
    );

    expect(screen.queryByTestId('toaster')).not.toBeInTheDocument();
    await toastSuccess('Saqlandi');
    expect(screen.getByTestId('toaster')).toBeInTheDocument();
    expect(successMock).toHaveBeenCalledWith('Saqlandi');
    first.unmount();

    render(
      <QueryProvider hasAuthCookie={false}>
        <Probe />
      </QueryProvider>,
    );

    expect(screen.queryByTestId('toaster')).not.toBeInTheDocument();
    await toastError('Xatolik');
    expect(screen.getByTestId('toaster')).toBeInTheDocument();
    expect(errorMock).toHaveBeenCalledWith('Xatolik');
  });

  it('mounts Toaster immediately when hasAuthCookie is true or undefined without pre-seeding session', async () => {
    const withTrue = render(
      <QueryProvider hasAuthCookie>
        <Probe />
      </QueryProvider>,
    );

    expect(screen.getByTestId('probe')).toHaveAttribute('data-hint', 'true');
    expect(screen.getByTestId('probe')).toHaveAttribute('data-seeded', 'undefined');
    expect(await screen.findByTestId('toaster')).toBeInTheDocument();
    withTrue.unmount();

    render(
      <QueryProvider>
        <Probe />
      </QueryProvider>,
    );

    expect(screen.getByTestId('probe')).toHaveAttribute('data-hint', 'undefined');
    expect(screen.getByTestId('probe')).toHaveAttribute('data-seeded', 'undefined');
    expect(await screen.findByTestId('toaster')).toBeInTheDocument();
  });
});
