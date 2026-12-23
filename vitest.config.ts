import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// Some tests play many complete games, and that takes a slow computer a while.
const testTimeout = 60_000;

// Separate from vite.config.ts, whose root is the browser client.
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'core', include: ['tests/core/**/*.test.{ts,tsx}'], testTimeout } },
      {
        // Runs inside the real Workers runtime, with real Durable Objects.
        plugins: [cloudflareTest({ wrangler: { configPath: './wrangler.jsonc' } })],
        test: { name: 'server', include: ['tests/server/**/*.test.ts'], testTimeout },
      },
    ],
  },
});
