import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
// Source lives in src/ (its index.html is the dev entry). The built site goes to docs/ for GitHub Pages.
// The index.html at the repo root is only a redirect to docs/. File names are kept stable.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
let sha = 'dev';
try { sha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || 'dev'; } catch {}
export default defineConfig({
  root: 'src',
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __BUILD_SHA__: JSON.stringify(sha) },
  build: { outDir: '../docs', emptyOutDir: true, target: 'es2022', rollupOptions: { output: { entryFileNames: 'assets/app.js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } } },
});
