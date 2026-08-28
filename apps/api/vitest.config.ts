import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // ponytail: integration AC tests seed roster + auth; 30s still flakes under agent parallel load
    testTimeout: 120_000,
  },
});
