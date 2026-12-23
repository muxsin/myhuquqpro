import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import enMessages from '@/shared/i18n/messages/en.json';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { DtmCalculator } from './dtm-calculator';

describe('DtmCalculator', () => {
  it('computes live DTM total, clamps out-of-range inputs, and renders disclaimer', async () => {
    const user = userEvent.setup();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <DtmCalculator />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('93.0')).toBeInTheDocument();
    expect(screen.getByText(uzMessages.dtmCalculator.disclaimer)).toBeInTheDocument();

    const secondInput = screen.getByLabelText(uzMessages.dtmCalculator.secondSubjectLabel);
    const mandatoryInput = screen.getByLabelText(uzMessages.dtmCalculator.mandatoryLabel);

    await user.type(secondInput, '63');
    await user.type(mandatoryInput, '33');
    expect(screen.getByText('189.0')).toBeInTheDocument();

    await user.clear(secondInput);
    await user.type(secondInput, '90');
    await user.clear(mandatoryInput);
    await user.type(mandatoryInput, '-5');
    expect(screen.getByText('156.0')).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: uzMessages.dtmCalculator.gradeLabel }));
    await user.click(await screen.findByRole('option', { name: 'C (51)' }));
    expect(screen.getByText('114.0')).toBeInTheDocument();
  });

  it('renders English labels', () => {
    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <DtmCalculator />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(enMessages.dtmCalculator.title)).toBeInTheDocument();
    expect(screen.getByText(enMessages.dtmCalculator.disclaimer)).toBeInTheDocument();
  });
});
