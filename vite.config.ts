import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vite';
// Source lives in src/ (its index.html is the dev entry). The built site goes to docs/ for GitHub Pages.
// The index.html at the repo root is only a redirect to docs/. File names are kept stable.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
let sha = 'dev';
try { sha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || 'dev'; } catch {}
/** Writes docs/sw.js: the list of every built file, under a name that changes whenever any of them does. */
const offline = { name: 'offline', apply: 'build' as const, closeBundle() {
  const out = new URL('./docs/', import.meta.url), h = createHash('sha256'), tpl = readFileSync(new URL('./src/sw.template.js', import.meta.url), 'utf8');
  const files = (readdirSync(out, { recursive: true, withFileTypes: true })).filter(f => f.isFile() && f.name !== 'sw.js')
    .map(f => `${f.parentPath}/${f.name}`.replace(/\\/g, '/').split('/docs/').pop()!.replace(/^\/+/, '').replace(/\/+/g, '/')).sort();
  for (const f of files) h.update(f).update(readFileSync(new URL(f, out)));
  h.update(tpl);
  writeFileSync(new URL('sw.js', out), tpl.replace("'__HASH__'", JSON.stringify(h.digest('hex').slice(0, 12))).replace('__FILES__', JSON.stringify(files)));
} };
export default defineConfig({
  plugins: [offline],
  root: 'src',
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __BUILD_SHA__: JSON.stringify(sha) },
  build: { outDir: '../docs', emptyOutDir: true, target: 'es2022', rollupOptions: { output: { entryFileNames: 'assets/app.js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } } },
});
