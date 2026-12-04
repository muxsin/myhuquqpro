import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CoinBalance, RankBadge } from './index';

describe('entities/user', () => {
  it('CoinBalance formats coins with thin-space thousands and tabular-nums', () => {
    render(<CoinBalance coins={1240} label="Tangalar: 1 240" variant="soft" size="sm" />);

    const balance = screen.getByLabelText('Tangalar: 1 240');
    expect(balance).toHaveTextContent('1 240');
    expect(balance).toHaveClass('tabular-nums');
  });

  it('RankBadge renders icon and rank label cleanly', () => {
    const { container, rerender } = render(<RankBadge icon="scale" label="Huquqshunos" />);
    expect(screen.getByText('Huquqshunos')).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');

    rerender(<RankBadge icon="missing-icon" label="Talaba" variant="neutral" size="sm" />);
    expect(screen.getByText('Talaba')).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});
