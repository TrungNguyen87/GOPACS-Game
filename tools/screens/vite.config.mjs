import { join } from 'node:path';
import { defineConfig } from 'vite';

// One page for each kind of screen: WHO is wall, phone or control. See screens.cjs.
const here = import.meta.dirname;
const who = process.env.WHO;
export default defineConfig({
  root: here,
  publicDir: false,
  logLevel: 'warn',
  build: { outDir: join(here, '../out/screens', who), emptyOutDir: true, target: 'es2022', rollupOptions: { input: join(here, `${who}.html`) } },
});
