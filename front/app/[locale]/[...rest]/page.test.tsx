import type * as NextNavigationModule from 'next/navigation';
import { describe, expect, it, vi } from 'vitest';

const notFoundMock = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return {
    ...actual,
    notFound: notFoundMock,
  };
});

const { default: LocaleCatchAllPage } = await import('./page');

describe('LocaleCatchAllPage', () => {
  it('calls notFound for unmatched paths', () => {
    expect(() => LocaleCatchAllPage()).toThrow('NEXT_NOT_FOUND');
    expect(notFoundMock).toHaveBeenCalledOnce();
  });
});
