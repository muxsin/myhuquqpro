import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/core/config/env.js';
import {
  assertLoadSeedAllowed,
  formatLoadUserEmail,
  parseLoadSeedArgs,
} from './seed-load-users.js';

describe('assertLoadSeedAllowed', () => {
  it('rejects when ALLOW_LOAD_SEED is not "true"', () => {
    for (const allowLoadSeed of [undefined, '', 'false', '1', 'TRUE', 'yes']) {
      expect(() => {
        assertLoadSeedAllowed({ allowLoadSeed, appUrl: 'http://localhost:3000' });
      }).toThrow(/ALLOW_LOAD_SEED/);
    }
  });

  it('rejects missing or invalid APP_URL', () => {
    for (const appUrl of [undefined, '', '   ', 'not-a-url']) {
      expect(() => {
        assertLoadSeedAllowed({ allowLoadSeed: 'true', appUrl });
      }).toThrow(/APP_URL/);
    }
  });

  it('rejects production myhuquqpro.uz hostnames case-insensitively', () => {
    const blockedUrls = [
      'https://myhuquqpro.uz',
      'http://myhuquqpro.uz',
      'https://MYHUQUQPRO.UZ/testlar',
      'https://myhuquqpro.uz:8443',
      'https://myhuquqpro.uz.',
      'https://www.myhuquqpro.uz',
      'https://WWW.MyHuquqPro.uz/login',
    ];

    for (const appUrl of blockedUrls) {
      expect(() => {
        assertLoadSeedAllowed({ allowLoadSeed: 'true', appUrl });
      }).toThrow(/production APP_URL/);
    }
  });

  it('allows localhost and staging URLs when ALLOW_LOAD_SEED=true', () => {
    const allowedUrls = [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'https://staging.myhuquqpro.uz',
      'https://preview.myhuquqpro.uz',
    ];

    for (const appUrl of allowedUrls) {
      expect(() => {
        assertLoadSeedAllowed({ allowLoadSeed: 'true', appUrl });
      }).not.toThrow();
    }
  });

  it('allows staging with NODE_ENV=production when ALLOW_LOAD_SEED=true without adding ALLOW_LOAD_SEED to env schema', () => {
    const parsed = parseEnv({
      NODE_ENV: 'production',
      TRUST_PROXY: '1',
      JWT_ACCESS_SECRET: 's'.repeat(32),
      DATABASE_URL: 'postgres://mhp:mhp@127.0.0.1:5432/mhp',
      APP_URL: 'https://staging.myhuquqpro.uz',
    });

    expect('ALLOW_LOAD_SEED' in parsed).toBe(false);
    expect(() => {
      assertLoadSeedAllowed({ allowLoadSeed: 'true', appUrl: parsed.APP_URL });
    }).not.toThrow();
  });
});

describe('formatLoadUserEmail', () => {
  it('zero-pads user indices to 4 digits', () => {
    expect(formatLoadUserEmail(1)).toBe('load-user-0001@example.uz');
    expect(formatLoadUserEmail(100)).toBe('load-user-0100@example.uz');
    expect(formatLoadUserEmail(1000)).toBe('load-user-1000@example.uz');
  });
});

describe('parseLoadSeedArgs', () => {
  it('parses optional --clean flag and rejects unknown arguments', () => {
    expect(parseLoadSeedArgs([])).toEqual({ clean: false });
    expect(parseLoadSeedArgs(['--clean'])).toEqual({ clean: true });
    expect(parseLoadSeedArgs(['--', '--clean'])).toEqual({ clean: true });
    expect(() => parseLoadSeedArgs(['--bogus'])).toThrow(/Unknown argument/);
  });
});
