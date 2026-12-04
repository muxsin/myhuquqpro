import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Input } from './input';
import { PasswordField } from './password-field';
import { TextAreaField } from './text-area-field';
import { TextField } from './text-field';

describe('Text inputs and fields', () => {
  it('renders Input with placeholder and typed value', async () => {
    const user = userEvent.setup();
    render(<Input placeholder="Ismingiz" />);

    const input = screen.getByPlaceholderText('Ismingiz');
    await user.type(input, 'Ali');
    expect(input).toHaveValue('Ali');
  });

  it('renders TextField with floating label, helper text, and error state', () => {
    const { rerender } = render(
      <TextField label="Email" helperText="Kirish uchun email kiriting" />,
    );

    const input = screen.getByLabelText('Email');
    expect(input).toHaveAccessibleDescription('Kirish uchun email kiriting');
    expect(input).not.toHaveAttribute('aria-invalid');

    rerender(<TextField label="Email" error="Email formati notoʻgʻri" />);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Email formati notoʻgʻri');
  });

  it('toggles password visibility in PasswordField', async () => {
    const user = userEvent.setup();
    render(<PasswordField label="Parol" />);

    const input = screen.getByLabelText('Parol');
    expect(input).toHaveAttribute('type', 'password');

    const toggle = screen.getByRole('button', { name: 'Show password' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await user.click(toggle);
    expect(input).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('renders TextAreaField with label, helperText, and error', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<TextAreaField label="Izoh" helperText="Kamida 10 ta belgi" />);

    const textarea = screen.getByLabelText('Izoh');
    await user.type(textarea, 'Savol matni');
    expect(textarea).toHaveValue('Savol matni');

    rerender(<TextAreaField label="Izoh" error="Maydon boʻsh" />);
    expect(textarea).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Maydon boʻsh');
  });
});
