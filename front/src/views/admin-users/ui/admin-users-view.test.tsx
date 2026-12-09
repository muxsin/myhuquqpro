import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { AdminUsersView } from './admin-users-view';

describe('AdminUsersView', () => {
  it('shows the heading and the empty state', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AdminUsersView />
      </NextIntlClientProvider>,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.admin.users.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(uzMessages.admin.users.emptyTitle)).toBeInTheDocument();
  });
});
