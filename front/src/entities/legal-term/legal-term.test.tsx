import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getLegalEnglish,
  getLegalEnglishServer,
  LegalEnglishResponseSchema,
  legalTermKeys,
  useLegalEnglish,
  type LegalEnglishResponse,
} from './index';

const sampleResponse: LegalEnglishResponse = {
  terms: [
    {
      id: 'le-1',
      en: 'Contract',
      translation: { uz: 'Shartnoma', ru: 'Договор', en: 'Contract' },
      category: 'civil',
      example: 'The parties signed a contract.',
      position: 0,
    },
  ],
  collocations: [
    {
      id: 'col-1',
      position: 0,
      phrase: 'breach of contract',
      meaning: { uz: 'shartnomani buzish' },
    },
  ],
};

describe('entities/legal-term', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('validates LegalEnglishResponseSchema and query keys', () => {
    expect(LegalEnglishResponseSchema.parse(sampleResponse)).toEqual(sampleResponse);
    expect(legalTermKeys.list()).toEqual(['legal-english', 'list']);
  });

  it('fetches legal english data on client and server and exposes terms/collocations', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify(sampleResponse), { status: 200 })),
      );
    vi.stubGlobal('fetch', fetchMock);

    expect(await getLegalEnglish()).toEqual(sampleResponse);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/legal-english');

    expect(await getLegalEnglishServer({ locale: 'uz' })).toEqual(sampleResponse);
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      next: { revalidate: 3_600, tags: ['legal-english'] },
    });

    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useLegalEnglish({ initialData: sampleResponse }), {
      wrapper,
    });
    await waitFor(() => {
      expect(result.current.terms).toEqual(sampleResponse.terms);
      expect(result.current.collocations).toEqual(sampleResponse.collocations);
    });
  });
});
