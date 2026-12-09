import { render, screen } from '@testing-library/react';
import type * as I18nModule from '@/shared/i18n';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleShell } from './locale-shell';

const { usePathnameMock } = vi.hoisted(() => ({
  usePathnameMock: vi.fn(() => '/'),
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    usePathname: usePathnameMock,
  };
});

function renderShell() {
  return render(
    <LocaleShell
      header={<header>site-header</header>}
      footer={<footer>site-footer</footer>}
      helpButton={<div>help-button</div>}
    >
      <div>page-content</div>
    </LocaleShell>,
  );
}

describe('LocaleShell', () => {
  beforeEach(() => {
    usePathnameMock.mockReset();
  });

  it('hides header, footer, helpButton, and outer main on /dev and /dev/extra', () => {
    for (const pathname of ['/dev', '/dev/extra']) {
      usePathnameMock.mockReturnValue(pathname);
      const { unmount } = renderShell();

      expect(screen.getByText('page-content')).toBeInTheDocument();
      expect(screen.queryByText('site-header')).not.toBeInTheDocument();
      expect(screen.queryByText('site-footer')).not.toBeInTheDocument();
      expect(screen.queryByText('help-button')).not.toBeInTheDocument();
      expect(screen.queryByRole('main')).not.toBeInTheDocument();

      unmount();
    }
  });

  it('hides header, footer, and helpButton while keeping outer main on /admin and /admin/users', () => {
    for (const pathname of ['/admin', '/admin/users']) {
      usePathnameMock.mockReturnValue(pathname);
      const { unmount } = renderShell();

      const main = screen.getByRole('main');
      expect(main).toContainElement(screen.getByText('page-content'));
      expect(screen.queryByText('site-header')).not.toBeInTheDocument();
      expect(screen.queryByText('site-footer')).not.toBeInTheDocument();
      expect(screen.queryByText('help-button')).not.toBeInTheDocument();

      unmount();
    }
  });

  it('renders header, main, footer, and helpButton on public routes', () => {
    usePathnameMock.mockReturnValue('/');
    renderShell();

    expect(screen.getByText('site-header')).toBeInTheDocument();
    expect(screen.getByRole('main')).toContainElement(screen.getByText('page-content'));
    expect(screen.getByText('site-footer')).toBeInTheDocument();
    expect(screen.getByText('help-button')).toBeInTheDocument();
  });
});
