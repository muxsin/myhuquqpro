import { describe, expect, it } from 'vitest';
import robots from './robots';

describe('app/robots', () => {
  it('disallows admin, api, profil, test/, natija, and duel across all locales while keeping /testlar allowed', () => {
    const result = robots();
    const rule = Array.isArray(result.rules) ? result.rules[0] : result.rules;

    expect(rule?.userAgent).toBe('*');
    expect(rule?.allow).toBe('/');
    expect(result.sitemap).toBe('https://myhuquqpro.uz/sitemap.xml');

    const disallow = Array.isArray(rule?.disallow)
      ? rule.disallow
      : rule?.disallow
        ? [rule.disallow]
        : [];

    expect(disallow).toContain('/api/');
    for (const prefix of ['', '/ru', '/en']) {
      for (const blocked of [
        '/admin',
        '/admin/',
        '/profil',
        '/profil/',
        '/test/',
        '/natija',
        '/natija/',
        '/duel',
        '/duel/',
      ]) {
        expect(disallow).toContain(`${prefix}${blocked}`);
      }
    }

    expect(disallow).not.toContain('/testlar');
    expect(disallow).not.toContain('/test');
  });
});
