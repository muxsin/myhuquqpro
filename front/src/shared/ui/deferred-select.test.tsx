import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DeferredSelect } from './deferred-select';

const options = [
  { value: 'a', label: 'Birinchi' },
  { value: 'b', label: 'Ikkinchi' },
];

function renderSelect(onValueChange = vi.fn()) {
  render(
    <>
      <span id="label">Tanlov</span>
      <DeferredSelect
        aria-labelledby="label"
        value="a"
        options={options}
        onValueChange={onValueChange}
      />
    </>,
  );
  return onValueChange;
}

describe('DeferredSelect', () => {
  it('shows the value before the menu is loaded, then opens on click', async () => {
    const user = userEvent.setup();
    const onValueChange = renderSelect();

    const trigger = screen.getByRole('combobox', { name: 'Tanlov' });
    expect(trigger).toHaveTextContent('Birinchi');
    expect(screen.queryByRole('option')).not.toBeInTheDocument();

    await user.click(trigger);
    await user.click(await screen.findByRole('option', { name: 'Ikkinchi' }));

    expect(onValueChange).toHaveBeenCalledWith('b');
  });

  it('opens from the keyboard', async () => {
    const user = userEvent.setup();
    renderSelect();

    await user.tab();
    await user.keyboard('{ArrowDown}');

    expect(await screen.findByRole('option', { name: 'Ikkinchi' })).toBeInTheDocument();
  });
});
