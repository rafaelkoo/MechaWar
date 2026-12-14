import { defineConfig } from 'vite';
// Source lives in src/ (its index.html is the dev entry). The built site goes to docs/ for GitHub Pages.
// The index.html at the repo root is only a redirect to docs/. File names are kept stable.
export default defineConfig({
  root: 'src',
  base: './',
  build: { outDir: '../docs', emptyOutDir: true, target: 'es2022', rollupOptions: { output: { entryFileNames: 'assets/app.js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } } },
});
