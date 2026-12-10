'use client';

import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import type { NavItem } from '../model/nav-items';

export type HeaderNavMenuProps = Readonly<{
  label: string;
  items: readonly NavItem[];
  isActive: boolean;
}>;

export function HeaderNavMenu({ label, items, isActive }: HeaderNavMenuProps) {
  const t = useTranslations('nav');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'inline-flex items-center gap-1 rounded-pill px-2.5 py-1.5 text-body2-m whitespace-nowrap transition-colors duration-300 ease-out xl:px-3',
          'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
          isActive
            ? 'bg-primary-soft text-primary-soft-foreground'
            : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
        )}
      >
        <span>{label}</span>
        <ChevronDown
          className={cn('size-4 transition-transform duration-200', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <ul
          role="menu"
          aria-label={label}
          className="absolute left-0 top-full z-50 mt-1.5 min-w-44 overflow-hidden rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-popover"
        >
          {items.map((item) => (
            <li key={item.href} role="none">
              <Link
                role="menuitem"
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex items-center gap-2 rounded-md px-2.5 py-2 text-body2-s text-foreground transition-colors duration-200 ease-out hover:bg-primary-soft hover:text-primary-soft-foreground focus-visible:bg-primary-soft focus-visible:text-primary-soft-foreground focus-visible:outline-none"
              >
                {t(item.key)}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
