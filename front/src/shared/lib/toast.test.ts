import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setToasterMounted, subscribeToastRequest, toastError, toastSuccess } from './toast';

const { successMock, errorMock } = vi.hoisted(() => ({
  successMock: vi.fn(),
  errorMock: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: successMock,
    error: errorMock,
  },
}));

describe('toast helpers', () => {
  beforeEach(() => {
    successMock.mockReset();
    errorMock.mockReset();
    setToasterMounted(false);
  });

  afterEach(() => {
    setToasterMounted(false);
  });

  it('queues toasts until Toaster mounts when a subscriber is active, then flushes immediately once mounted', async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToastRequest(listener);

    const pendingSuccess = toastSuccess('Muvaffaqiyatli');
    await Promise.resolve();
    await Promise.resolve();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(successMock).not.toHaveBeenCalled();

    setToasterMounted(true);
    await pendingSuccess;
    expect(successMock).toHaveBeenCalledWith('Muvaffaqiyatli');

    await toastError('Xatolik yuz berdi');
    expect(listener).toHaveBeenCalledTimes(2);
    expect(errorMock).toHaveBeenCalledWith('Xatolik yuz berdi');

    unsubscribe();
  });

  it('resolves immediately when no toast subscriber is registered', async () => {
    await toastSuccess('Keyingi');
    expect(successMock).toHaveBeenCalledWith('Keyingi');
  });
});
