import { execSync } from 'node:child_process';
import { configDefaults, defineConfig } from 'vitest/config';

const DB_TESTS = 'src/**/*.db.test.ts';

const hasContainerRuntime = (): boolean => {
  try {
    execSync('docker info', { stdio: 'ignore', timeout: 15_000 });
    return true;
  } catch {
    return false;
  }
};

export default defineConfig({
  test: {
    environment: 'node',
    restoreMocks: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts'],
          exclude: [...configDefaults.exclude, DB_TESTS],
        },
      },
      ...(hasContainerRuntime()
        ? [
            {
              extends: true as const,
              test: {
                name: 'db',
                include: [DB_TESTS],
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
