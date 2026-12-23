import { defineConfig } from 'vite';
import { guides } from './scripts/guides.ts';

export default defineConfig({
  root: 'src/client',
  publicDir: '../../public',
  plugins: [guides()],
  build: {
    outDir: '../../dist/client',
    emptyOutDir: true,
    target: 'es2022',
    // The game, and the page that the guides in docs/ are poured into.
    rolldownOptions: { input: { index: 'src/client/index.html', guide: 'src/client/guide.html' } },
  },
});
