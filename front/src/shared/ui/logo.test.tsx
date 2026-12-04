import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { Logo } from './logo';

describe('Logo', () => {
  it('renders brand wordmark and link when href is provided', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <Logo href="/" />
      </NextIntlClientProvider>,
    );

    const link = screen.getByRole('link', { name: 'MyHuquqPro' });
    expect(link).toHaveAttribute('href', '/');
    expect(link).toHaveTextContent('MyHuquqPro');
  });

  it('renders mark-only label when showWordmark is false without href', () => {
    render(<Logo showWordmark={false} label="MyHuquqPro belgi" />);

    expect(screen.getByLabelText('MyHuquqPro belgi')).toBeInTheDocument();
    expect(screen.queryByText('MyHuquq')).not.toBeInTheDocument();
  });
});
