import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  consultingKeys,
  ConsultingResponseSchema,
  getConsulting,
  getConsultingServer,
  getLaws,
  getLawsServer,
  lawKeys,
  LawsResponseSchema,
  useConsulting,
  useLaws,
  type ConsultingResponse,
  type LawsResponse,
} from './index';

const sampleLaws: LawsResponse = {
  items: [
    {
      id: 'law-1',
      position: 1,
      number: 'OʻRQ-837',
      title: { uz: 'Konstitutsiya' },
      url: 'https://lex.uz',
    },
  ],
};

const sampleConsulting: ConsultingResponse = {
  cases: [
    {
      id: 'case-1',
      position: 1,
      badge: { uz: 'Mehnat huquqi' },
      title: { uz: 'Asossiz ishdan boʻshatish' },
      solution: { uz: 'Sud orqali ishga tiklandi.' },
    },
  ],
};

describe('entities/law', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('validates schemas and query keys for laws and consulting', () => {
    expect(LawsResponseSchema.parse(sampleLaws)).toEqual(sampleLaws);
    expect(ConsultingResponseSchema.parse(sampleConsulting)).toEqual(sampleConsulting);
    expect(lawKeys.list()).toEqual(['laws', 'list']);
    expect(consultingKeys.list()).toEqual(['consulting', 'list']);
  });

  it('fetches laws and consulting on client and server and exposes hook data', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/laws')) {
        return Promise.resolve(new Response(JSON.stringify(sampleLaws), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify(sampleConsulting), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    expect(await getLaws()).toEqual(sampleLaws);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/laws');

    expect(await getLawsServer({ locale: 'uz' })).toEqual(sampleLaws);
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      next: { revalidate: 3_600, tags: ['laws'] },
    });

    expect(await getConsulting()).toEqual(sampleConsulting);
    expect(fetchMock.mock.calls[2]?.[0]).toBe('/api/consulting');

    expect(await getConsultingServer({ locale: 'uz' })).toEqual(sampleConsulting);
    expect(fetchMock.mock.calls[3]?.[1]).toMatchObject({
      next: { revalidate: 3_600, tags: ['consulting'] },
    });

    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result: lawsHook } = renderHook(() => useLaws({ initialData: sampleLaws }), {
      wrapper,
    });
    const { result: consultingHook } = renderHook(
      () => useConsulting({ initialData: sampleConsulting }),
      { wrapper },
    );

    await waitFor(() => {
      expect(lawsHook.current.items).toEqual(sampleLaws.items);
      expect(consultingHook.current.cases).toEqual(sampleConsulting.cases);
    });
  });
});
