import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import type { ArticleCardDto } from '@/entities/article';
import { CONTACTS, ROUTES } from '@/shared/config';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { HomeArticles } from '../index';

const articles: readonly ArticleCardDto[] = [1, 2, 3, 4].map((index) => ({
  id: `art-${index}`,
  legacyId: null,
  slug: `maqola-${index}`,
  category: 'konstitutsiya',
  relatedTopicId: null,
  title: `Maqola ${index}`,
  summary: 'Qisqa',
  authorName: 'Nodirbek Jalilov',
  publishedAt: null,
  updatedAt: '2026-02-15T10:00:00.000Z',
  readingMinutes: 3,
  contentLocale: 'uz',
}));

function renderHomeArticles(items: readonly ArticleCardDto[]) {
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <HomeArticles articles={items} />
    </NextIntlClientProvider>,
  );
}

describe('HomeArticles', () => {
  it('shows three articles, the list link and the paid service', () => {
    renderHomeArticles(articles);

    expect(screen.getByRole('link', { name: uzMessages.homeArticles.allLink })).toHaveAttribute(
      'href',
      ROUTES.articles,
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Maqola 3' })).toBeInTheDocument();
    expect(screen.queryByText('Maqola 4')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: uzMessages.articles.paidServiceTitle }),
    ).toBeInTheDocument();
    expect(screen.getByText(/^149\s000 soʻm$/)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: uzMessages.articles.paidServiceAction }),
    ).toHaveAttribute('href', CONTACTS.telegramUrl);
  });

  it('renders nothing without articles', () => {
    const { container } = renderHomeArticles([]);

    expect(container).toBeEmptyDOMElement();
  });
});
