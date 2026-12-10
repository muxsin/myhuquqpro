import { beforeEach, describe, expect, it, vi } from 'vitest';
import { subscribeToastRequest, toastError, toastSuccess } from './toast';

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
  });

  it('notifies subscribers, forwards toastSuccess and toastError to sonner, and stops after unsubscribe', async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToastRequest(listener);

    await toastSuccess('Muvaffaqiyatli');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(successMock).toHaveBeenCalledWith('Muvaffaqiyatli');

    await toastError('Xatolik yuz berdi');
    expect(listener).toHaveBeenCalledTimes(2);
    expect(errorMock).toHaveBeenCalledWith('Xatolik yuz berdi');

    unsubscribe();

    await toastSuccess('Keyingi');
    expect(listener).toHaveBeenCalledTimes(2);
    expect(successMock).toHaveBeenCalledWith('Keyingi');
  });
});
