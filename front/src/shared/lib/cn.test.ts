import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('keeps custom typography classes alongside text color classes', () => {
    expect(cn('text-h1', 'text-primary')).toBe('text-h1 text-primary');
    expect(cn('text-reading', 'text-muted-foreground')).toBe('text-reading text-muted-foreground');
  });

  it('resolves conflicts between custom typography classes', () => {
    expect(cn('text-h1', 'text-body-m')).toBe('text-body-m');
    expect(cn('text-label-s', 'text-caption')).toBe('text-caption');
  });

  it('merges standard Tailwind utilities and skips falsy values', () => {
    const isHidden = false;

    expect(cn('px-2 py-1', isHidden && 'hidden', 'px-4')).toBe('py-1 px-4');
  });
});
