import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // ponytail: integration AC tests seed roster + auth; 5s default flakes under pnpm -r parallel load
    testTimeout: 30_000,
  },
});
