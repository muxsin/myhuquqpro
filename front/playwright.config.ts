import { defineConfig, devices } from '@playwright/test';

const PORT = 3000;
const BASE_URL = `http://localhost:${PORT}`;
const E2E_REVALIDATE_SECRET =
  process.env['REVALIDATE_SECRET'] ?? 'e2e-only-revalidate-secret-value';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 2 : 0,
  reporter: 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: 'tablet',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 768, height: 1024 },
      },
    },
    {
      name: 'mobile',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
      },
    },
  ],
  webServer: [
    {
      command: 'npm --prefix ../backend run e2e:server',
      url: 'http://127.0.0.1:4000/__e2e/health',
      reuseExistingServer: !process.env['CI'],
      timeout: 120_000,
      env: {
        REVALIDATE_URL: `http://127.0.0.1:${PORT}/api/revalidate`,
        REVALIDATE_SECRET: E2E_REVALIDATE_SECRET,
        OWNER_EMAIL: process.env['OWNER_EMAIL'] ?? 'e2e-owner@example.com',
        OWNER_PASSWORD: process.env['OWNER_PASSWORD'] ?? 'E2eOwnerPass123!',
      },
    },
    {
      command: `npm run build && npm run start -- --port ${PORT}`,
      url: BASE_URL,
      reuseExistingServer: !process.env['CI'],
      timeout: 120_000,
      env: {
        NEXT_PUBLIC_API_URL: '/api',
        NEXT_PUBLIC_SOCKET_URL: 'http://localhost:4000',
        API_INTERNAL_URL: 'http://127.0.0.1:4000/api',
        REVALIDATE_SECRET: E2E_REVALIDATE_SECRET,
      },
    },
  ],
});
