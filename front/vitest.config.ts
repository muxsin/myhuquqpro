import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/shared/config/test-setup.ts'],
    restoreMocks: true,
    server: {
      deps: {
        inline: ['next-intl'],
      },
    },
    include: ['src/**/*.test.{ts,tsx}', 'app/**/*.test.{ts,tsx}', 'proxy.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}', 'proxy.ts'],
      exclude: [
        '**/*.test.{ts,tsx}',
        'src/shared/config/test-setup.ts',
        'src/shared/i18n/request.ts',
        '**/*.d.ts',
      ],
      reporter: ['text-summary', 'text'],
      thresholds: {
        lines: 80,
        branches: 75,
      },
    },
  },
});
