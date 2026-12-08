import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ruMessages from '@/shared/i18n/messages/ru.json';
import uzMessages from '@/shared/i18n/messages/uz.json';
import {
  getLectures,
  getLecturesServer,
  LectureBody,
  LectureItemSchema,
  lectureKeys,
  LecturesResponseSchema,
  useLectures,
  type LectureItem,
  type LecturesResponse,
} from './index';

const sampleLectures: readonly LectureItem[] = [
  {
    id: 'lec-2',
    position: 1,
    heading: { uz: 'Ikkinchi boʻlim', ru: 'Второй раздел' },
    body: {
      uz: 'Birinchi xatboshi.\n\nIkkinchi xatboshi.',
      ru: 'Первый абзац.\n\nВторой абзац.',
    },
  },
  {
    id: 'lec-1',
    position: 0,
    heading: { uz: 'Birinchi boʻlim', ru: 'Первый раздел' },
    body: { uz: 'Kirish matni.', ru: 'Вводный текст.' },
  },
];

describe('entities/lecture', () => {
  it('validates LectureItemSchema and rejects negative positions', () => {
    expect(LectureItemSchema.parse(sampleLectures[0])).toEqual(sampleLectures[0]);
    expect(() => LectureItemSchema.parse({ ...sampleLectures[0], position: -1 })).toThrow();
  });

  it('renders lectures sorted by position at reading width with headings and paragraphs', () => {
    const { container, rerender } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <LectureBody lectures={sampleLectures} />
      </NextIntlClientProvider>,
    );

    const article = container.querySelector('article');
    expect(article).toHaveClass('max-w-reading');

    const headings = screen.getAllByRole('heading', { level: 2 });
    expect(headings.map((el) => el.textContent)).toEqual(['Birinchi boʻlim', 'Ikkinchi boʻlim']);

    const paragraphs = container.querySelectorAll('p');
    expect(paragraphs).toHaveLength(3);
    expect(paragraphs[0]).toHaveClass('text-reading');
    expect(paragraphs[1]).toHaveTextContent('Birinchi xatboshi.');
    expect(paragraphs[2]).toHaveTextContent('Ikkinchi xatboshi.');

    rerender(
      <NextIntlClientProvider locale="ru" messages={ruMessages}>
        <LectureBody lectures={sampleLectures} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Первый раздел' })).toBeInTheDocument();
    expect(screen.getByText('Второй абзац.')).toBeInTheDocument();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('validates LecturesResponseSchema, fetches lectures, and exposes items from useLectures', async () => {
    const sampleResponse: LecturesResponse = {
      items: [
        {
          topicId: 'konstitutsiya',
          topicName: { uz: 'Konstitutsiya' },
          sort: 1,
          paragraphs: [
            {
              position: 0,
              heading: { uz: 'Kirish' },
              body: { uz: 'Asosiy qoidalar.' },
            },
          ],
        },
      ],
    };

    expect(LecturesResponseSchema.parse(sampleResponse)).toEqual(sampleResponse);
    expect(lectureKeys.list()).toEqual(['lectures', 'list']);

    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify(sampleResponse), { status: 200 })),
      );
    vi.stubGlobal('fetch', fetchMock);

    expect(await getLectures()).toEqual(sampleResponse);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/lectures');

    expect(await getLecturesServer({ locale: 'uz' })).toEqual(sampleResponse);
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      next: { revalidate: 3_600, tags: ['lectures'] },
    });

    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useLectures({ initialData: sampleResponse }), { wrapper });
    await waitFor(() => expect(result.current.items).toEqual(sampleResponse.items));
  });
});
