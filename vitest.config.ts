import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts, whose root is the browser client.
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'core', include: ['tests/core/**/*.test.ts'] } },
      {
        // Runs inside the real Workers runtime, with real Durable Objects.
        plugins: [cloudflareTest({ wrangler: { configPath: './wrangler.jsonc' } })],
        test: { name: 'server', include: ['tests/server/**/*.test.ts'] },
      },
    ],
  },
});
