import { configDefaults, defineConfig } from 'vitest/config';
import { resolvePgTarget } from './tests/setup/postgres.js';

const DB_TESTS = ['src/**/*.db.test.ts', 'seed/**/*.db.test.ts'];
const hasDb = (await resolvePgTarget()) !== undefined;

export default defineConfig({
  test: {
    environment: 'node',
    restoreMocks: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts', 'seed/**/*.test.ts'],
          exclude: [...configDefaults.exclude, ...DB_TESTS],
        },
      },
      ...(hasDb
        ? [
            {
              extends: true as const,
              test: {
                name: 'db',
                include: DB_TESTS,
                globalSetup: ['tests/setup/global-setup.ts'],
                hookTimeout: 120_000,
                testTimeout: 20_000,
              },
            },
          ]
        : []),
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/server.ts'],
      reporter: ['text-summary', 'text'],
      thresholds: {
        lines: 90,
        branches: 85,
        'src/core/**': { lines: 90, branches: 85 },
      },
    },
  },
});
