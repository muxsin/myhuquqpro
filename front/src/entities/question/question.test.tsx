import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AnswerOption } from './index';

describe('entities/question AnswerOption', () => {
  it('renders letter badge, keyboard hint, and handles click in idle state', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(
      <AnswerOption
        letter="A"
        text="Oʻzbekiston Respublikasi Konstitutsiyasi"
        keyboardHint="1"
        onClick={onClick}
      />,
    );

    const button = screen.getByRole('button', {
      name: /Oʻzbekiston Respublikasi Konstitutsiyasi/,
    });
    expect(button).toHaveAttribute('data-state', 'idle');
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('1')).toBeInTheDocument();

    await user.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('renders selected, correct, wrong, and disabled states accessibly', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    const { rerender, container } = render(
      <AnswerOption letter="B" text="Tanlangan javob" state="selected" />,
    );
    expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button')).toHaveAttribute('data-state', 'selected');

    rerender(<AnswerOption letter="C" text="Toʻgʻri javob" state="correct" />);
    expect(screen.getByRole('button')).toHaveAttribute('data-state', 'correct');
    expect(container.querySelector('svg.lucide-check')).toBeInTheDocument();

    rerender(<AnswerOption letter="D" text="Notoʻgʻri javob" state="wrong" />);
    expect(screen.getByRole('button')).toHaveAttribute('data-state', 'wrong');
    expect(container.querySelector('svg.lucide-x')).toBeInTheDocument();

    rerender(<AnswerOption letter="A" text="Oʻchirilgan" state="disabled" onClick={onClick} />);
    const disabledButton = screen.getByRole('button');
    expect(disabledButton).toBeDisabled();
    await user.click(disabledButton);
    expect(onClick).not.toHaveBeenCalled();
  });
});
