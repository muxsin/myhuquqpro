import { describe, expect, it } from 'vitest';
import robots from './robots';

describe('app/robots', () => {
  it('disallows /duel/, /ru/duel/, /en/duel/, /api/, and /admin/', () => {
    const result = robots();
    const rule = Array.isArray(result.rules) ? result.rules[0] : result.rules;
    expect(rule?.disallow).toEqual(['/duel/', '/ru/duel/', '/en/duel/', '/api/', '/admin/']);
  });
});
