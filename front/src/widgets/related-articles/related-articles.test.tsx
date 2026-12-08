import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import type { ArticleCardDto } from '@/entities/article';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { RelatedArticles } from './index';

function makeArticle(index: number): ArticleCardDto {
  return {
    id: `art-${index}`,
    legacyId: null,
    slug: `maqola-${index}`,
    category: 'konstitutsiya',
    relatedTopicId: 'konstitutsiya',
    title: `Maqola ${index}`,
    summary: `Maqola ${index} qisqa tavsifi.`,
    authorName: 'Nodirbek Jalilov',
    publishedAt: '2026-02-15T10:00:00.000Z',
    updatedAt: '2026-02-15T10:00:00.000Z',
    readingMinutes: 4,
    contentLocale: 'uz',
  };
}

describe('widgets/related-articles', () => {
  it('renders nothing when articles list is empty', () => {
    const { container } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <RelatedArticles articles={[]} />
      </NextIntlClientProvider>,
    );

    expect(container.firstChild).toBeNull();
  });

  it('renders up to 3 related ArticleCard links', () => {
    const articles = [makeArticle(1), makeArticle(2), makeArticle(3), makeArticle(4)];

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <RelatedArticles articles={articles} />
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 2, name: uzMessages.articles.relatedTitle }),
    ).toBeInTheDocument();

    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(3);
    expect(links[0]).toHaveAttribute('href', '/maqolalar/maqola-1');
    expect(links[2]).toHaveAttribute('href', '/maqolalar/maqola-3');
    expect(screen.queryByText('Maqola 4')).not.toBeInTheDocument();
  });
});
