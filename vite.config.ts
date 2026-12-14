import { defineConfig } from 'vite';
// The built site goes to docs/ so GitHub Pages can serve it from the main branch. File names are kept stable.
export default defineConfig({
  base: './',
  build: { outDir: 'docs', emptyOutDir: true, target: 'es2022', rollupOptions: { output: { entryFileNames: 'assets/app.js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } } },
});
