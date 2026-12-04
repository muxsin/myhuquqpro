import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Checkbox } from './checkbox';
import { SelectField } from './select-field';

describe('Checkbox and SelectField', () => {
  it('toggles Checkbox via its label', async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();

    render(<Checkbox label="Shartlarga roziman" onCheckedChange={onCheckedChange} />);

    const checkbox = screen.getByRole('checkbox', { name: 'Shartlarga roziman' });
    expect(checkbox).not.toBeChecked();

    await user.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it('renders standalone Checkbox without label', () => {
    render(<Checkbox aria-label="Tanlash" />);
    expect(screen.getByRole('checkbox', { name: 'Tanlash' })).toBeInTheDocument();
  });

  it('opens SelectField options, selects an item, and shows error or helperText', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();

    const { rerender } = render(
      <SelectField
        label="Boʻlim"
        placeholder="Tanlang"
        helperText="Mavzuni tanlang"
        onValueChange={onValueChange}
        options={[
          { value: 'const', label: 'Konstitutsiya' },
          { value: 'civil', label: 'Fuqarolik huquqi' },
        ]}
      />,
    );

    const trigger = screen.getByRole('combobox', { name: 'Boʻlim' });
    await user.click(trigger);

    const option = await screen.findByRole('option', { name: 'Fuqarolik huquqi' });
    await user.click(option);

    expect(onValueChange).toHaveBeenCalledWith('civil');

    rerender(
      <SelectField
        label="Boʻlim"
        error="Boʻlim tanlanmagan"
        options={[{ value: 'const', label: 'Konstitutsiya' }]}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Boʻlim tanlanmagan');
  });
});
