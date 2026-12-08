import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cheatsheetKeys,
  CheatsheetResponseSchema,
  getCheatsheet,
  getCheatsheetServer,
  useCheatsheet,
  type CheatsheetResponse,
} from './index';

const sampleResponse: CheatsheetResponse = {
  items: [
    {
      id: 'cs-1',
      position: 1,
      topic: { uz: 'Konstitutsiya' },
      metric: { uz: 'Saylov yoshi' },
      rule: { uz: '18 yoshdan boshlab' },
    },
  ],
};

describe('entities/cheatsheet', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('validates CheatsheetResponseSchema and query keys', () => {
    expect(CheatsheetResponseSchema.parse(sampleResponse)).toEqual(sampleResponse);
    expect(cheatsheetKeys.list()).toEqual(['cheatsheet', 'list']);
  });

  it('fetches cheatsheet on client and server and exposes items from useCheatsheet', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify(sampleResponse), { status: 200 })),
      );
    vi.stubGlobal('fetch', fetchMock);

    expect(await getCheatsheet()).toEqual(sampleResponse);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/cheatsheet');

    expect(await getCheatsheetServer({ locale: 'uz' })).toEqual(sampleResponse);
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      next: { revalidate: 3_600, tags: ['cheatsheet'] },
    });

    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useCheatsheet({ initialData: sampleResponse }), {
      wrapper,
    });
    await waitFor(() => expect(result.current.items).toEqual(sampleResponse.items));
  });
});
