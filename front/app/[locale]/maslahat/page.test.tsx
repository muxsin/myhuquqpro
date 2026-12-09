import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as LawEntityModule from '@/entities/law';
import { CONTACTS, LEX_UZ_URL } from '@/shared/config';
import uzMessages from '@/shared/i18n/messages/uz.json';
import type * as ConsultingViewModule from '@/views/consulting';

const { getConsultingServerMock, getLawsServerMock, setRequestLocaleMock } = vi.hoisted(() => ({
  getConsultingServerMock: vi.fn(),
  getLawsServerMock: vi.fn(),
  setRequestLocaleMock: vi.fn(),
}));

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
  getTranslations: async ({ namespace }: { namespace: 'consulting' | 'nav' }) => {
    const bundle = uzMessages[namespace] as Record<string, unknown>;
    return (key: string) => {
      const value = bundle[key];
      return typeof value === 'string' ? value : key;
    };
  },
}));

vi.mock('@/entities/law', async () => {
  const actual = await vi.importActual<typeof LawEntityModule>('@/entities/law');
  return {
    ...actual,
    getConsultingServer: getConsultingServerMock,
    getLawsServer: getLawsServerMock,
  };
});

vi.mock('@/views/consulting', async () => {
  const actual = await vi.importActual<typeof ConsultingViewModule>('@/views/consulting');
  return {
    ...actual,
    ConsultingView: () => <div data-testid="consulting-view" />,
  };
});

import ConsultingPage, { generateMetadata } from './page';

describe('app/[locale]/maslahat/page', () => {
  beforeEach(() => {
    getConsultingServerMock.mockReset();
    getLawsServerMock.mockReset();
    setRequestLocaleMock.mockReset();
  });

  it('builds metadata with canonical and hreflang alternates', async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: 'uz' }) });

    expect(metadata.title).toBe(uzMessages.consulting.metaTitle);
    expect(metadata.alternates).toEqual({
      canonical: 'https://myhuquqpro.uz/maslahat',
      languages: {
        uz: 'https://myhuquqpro.uz/maslahat',
        ru: 'https://myhuquqpro.uz/ru/maslahat',
        en: 'https://myhuquqpro.uz/en/maslahat',
        'x-default': 'https://myhuquqpro.uz/maslahat',
      },
    });
  });

  it('renders LegalService + BreadcrumbList JSON-LD script in page output', async () => {
    getConsultingServerMock.mockResolvedValue({ cases: [] });
    getLawsServerMock.mockResolvedValue({
      items: [{ id: 'l1', position: 1, number: '1', title: { uz: 'Law' }, url: LEX_UZ_URL }],
    });

    const element = await ConsultingPage({ params: Promise.resolve({ locale: 'uz' }) });
    const html = renderToStaticMarkup(element);

    expect(setRequestLocaleMock).toHaveBeenCalledWith('uz');
    expect(html).toContain('application/ld+json');
    expect(html).toContain('LegalService');
    expect(html).toContain('BreadcrumbList');
    expect(html).toContain(CONTACTS.lawyerName);
  });
});
