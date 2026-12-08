import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ArticleBody } from './index';

describe('widgets/article-body', () => {
  it('renders sanitized article html inside .article-prose and max-w-reading', () => {
    const { container } = render(
      <ArticleBody html='<h2 id="asosiy-qoida">Asosiy qoida</h2><p>Matn qismi.</p>' />,
    );

    const wrapper = container.firstElementChild;
    expect(wrapper).toHaveClass('article-prose', 'max-w-reading');
    expect(screen.getByRole('heading', { level: 2, name: 'Asosiy qoida' })).toHaveAttribute(
      'id',
      'asosiy-qoida',
    );
    expect(screen.getByText('Matn qismi.')).toBeInTheDocument();
  });
});
