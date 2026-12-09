import { describe, expect, it } from 'vitest';
import robots from './robots';

describe('app/robots', () => {
  it('disallows duel, api and admin paths for every locale', () => {
    const result = robots();
    const rule = Array.isArray(result.rules) ? result.rules[0] : result.rules;
    expect(rule?.disallow).toEqual([
      '/duel/',
      '/ru/duel/',
      '/en/duel/',
      '/api/',
      '/admin',
      '/admin/',
      '/ru/admin',
      '/ru/admin/',
      '/en/admin',
      '/en/admin/',
    ]);
  });
});
