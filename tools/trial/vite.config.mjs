import { join } from 'node:path';
import { defineConfig } from 'vite';

// The whole game in one page, without a server. See build.mjs.
const here = import.meta.dirname;
export default defineConfig({
  root: here,
  base: './',
  publicDir: false,
  logLevel: 'warn',
  build: { outDir: join(here, '../out/trial-parts'), emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 5000, minify: false, cssMinify: false, rolldownOptions: { output: { codeSplitting: false } } },
  // The page gets its letters from Google Fonts instead of from own files.
  resolve: { alias: [{ find: /^@fontsource\/.*$/, replacement: join(here, 'empty.css') }] },
});
