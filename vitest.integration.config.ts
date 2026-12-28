import { defineConfig } from 'vitest/config';
import { defineConfig as defineViteConfig } from 'vite';

export default defineConfig({
  test: {
    // Integration test configuration
    // Load .env.local for integration tests
    envDir: './',
  },
  // Vite configuration for integration tests
  ...defineViteConfig({
    mode: 'integration',
  }),
});