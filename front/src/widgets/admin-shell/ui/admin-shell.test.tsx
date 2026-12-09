import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import { sessionKeys, type SessionUser } from '@/entities/session';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ADMIN_SECTIONS } from '../model/sections';
import { AdminShell } from './admin-shell';

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    usePathname: () => '/admin/users',
    useRouter: () => ({ replace: vi.fn() }),
  };
});

const admin: SessionUser = {
  id: 'u-1',
  email: 'admin@example.uz',
  name: 'Admin',
  role: 'admin',
  isOwner: false,
  locale: 'uz',
  proUntil: null,
  coins: 0,
  xp: 0,
  rank: { key: 'stajyor', label: 'Stajyor', icon: 'notebook-pen', minXp: 0, nextMinXp: 100 },
} as SessionUser;

function renderShell() {
  const client = new QueryClient();
  client.setQueryData(sessionKeys.me(), admin);
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <AdminShell toolbar={<span>Toolbar slot</span>}>
          <p>Content</p>
        </AdminShell>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('AdminShell', () => {
  it('lists every section with the current one marked', () => {
    renderShell();
    const nav = screen.getByRole('navigation', { name: uzMessages.admin.navLabel });
    expect(within(nav).getAllByRole('link')).toHaveLength(ADMIN_SECTIONS.length);
    expect(
      within(nav).getByRole('link', { name: uzMessages.admin.sections.users }),
    ).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Toolbar slot')).toBeInTheDocument();
    expect(screen.getByText('Content')).toBeInTheDocument();
  });

  it('opens the menu drawer and shows the user menu', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(screen.getByRole('button', { name: uzMessages.admin.openMenu }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByRole('link')).toHaveLength(ADMIN_SECTIONS.length);
  });
});
