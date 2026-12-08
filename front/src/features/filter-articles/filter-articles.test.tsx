import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type * as NextNavigationModule from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ArticleCategoryFilter } from './index';

const { replaceMock, searchParamsState } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  searchParamsState: { current: new URLSearchParams() },
}));

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return {
    ...actual,
    useSearchParams: () => searchParamsState.current,
  };
});

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ replace: replaceMock }),
  };
});

describe('features/filter-articles', () => {
  beforeEach(() => {
    replaceMock.mockReset();
    searchParamsState.current = new URLSearchParams();
  });

  it('renders 12 chips, marks active state with aria-pressed, and syncs ?kategoriya=', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    searchParamsState.current = new URLSearchParams('kategoriya=konstitutsiya');

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <ArticleCategoryFilter onChange={onChange} />
      </NextIntlClientProvider>,
    );

    const group = screen.getByRole('group', { name: uzMessages.articles.filterLabel });
    expect(group).toBeInTheDocument();

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(12);

    const constitutionChip = screen.getByRole('button', { name: 'Konstitutsiya' });
    const allChip = screen.getByRole('button', { name: 'Barchasi' });
    expect(constitutionChip).toHaveAttribute('aria-pressed', 'true');
    expect(allChip).toHaveAttribute('aria-pressed', 'false');

    await user.click(screen.getByRole('button', { name: 'Oila huquqi' }));
    expect(replaceMock).toHaveBeenCalledWith('/maqolalar?kategoriya=oila-huquqi', {
      scroll: false,
    });
    expect(onChange).toHaveBeenCalledWith('oila-huquqi');

    await user.click(allChip);
    expect(replaceMock).toHaveBeenCalledWith('/maqolalar', { scroll: false });
    expect(onChange).toHaveBeenCalledWith('all');
  });
});
