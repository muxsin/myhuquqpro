import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './button';

describe('Button', () => {
  it('renders label and triggers click handler when enabled', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(<Button onClick={onClick}>Testni boshlash</Button>);
    await user.click(screen.getByRole('button', { name: 'Testni boshlash' }));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('preserves label in DOM, sets aria-busy and aria-disabled, and blocks clicks while loading', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(
      <Button loading variant="accent" size="lg" onClick={onClick}>
        Saqlash
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Saqlash' });
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAttribute('aria-disabled', 'true');

    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('uses aria-disabled and shows disabledReason tooltip on hover or focus', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(
      <Button disabled disabledReason="PRO obuna kerak" onClick={onClick}>
        Ochish
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Ochish' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).not.toBeDisabled();

    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Ochish' })).toHaveAttribute('data-state'),
    );
    await user.hover(screen.getByRole('button', { name: 'Ochish' }));
    const tooltips = await screen.findAllByText('PRO obuna kerak');
    expect(tooltips.length).toBeGreaterThan(0);
  });

  it('renders child element when asChild is true and preserves onClick and disabled guard', async () => {
    const user = userEvent.setup();
    const onEnabledClick = vi.fn((event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
    });
    const onDisabledClick = vi.fn();

    const { rerender } = render(
      <Button asChild variant="soft" size="sm" onClick={onEnabledClick}>
        <a href="https://myhuquqpro.uz/tests">Testlar</a>
      </Button>,
    );

    const link = screen.getByRole('link', { name: 'Testlar' });
    expect(link).toHaveAttribute('href', 'https://myhuquqpro.uz/tests');
    await user.click(link);
    expect(onEnabledClick).toHaveBeenCalledOnce();

    rerender(
      <Button asChild disabled variant="soft" size="sm" onClick={onDisabledClick}>
        <a href="https://myhuquqpro.uz/tests">Testlar</a>
      </Button>,
    );

    const disabledLink = screen.getByRole('link', { name: 'Testlar' });
    expect(disabledLink).toHaveAttribute('aria-disabled', 'true');
    await user.click(disabledLink);
    expect(onDisabledClick).not.toHaveBeenCalled();
  });
});
