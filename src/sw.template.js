// Written by the build (vite.config.ts) from src/sw.template.js. Do not edit docs/sw.js by hand.
const V = '__HASH__', GAME = 'mechawar-' + V, FONTS = 'mechawar-fonts';
const FILES = __FILES__;
const at = f => new URL(f, self.registration.scope).href;

// Every file, or nothing: a half-downloaded version never takes over. ?v= gets past the host's own caches.
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(GAME);
  try {
    await Promise.all(FILES.map(async f => {
      const r = await fetch(at(f) + '?v=' + V, { cache: 'reload' });
      if (!r.ok) throw new Error(f + ' ' + r.status);
      await c.put(at(f), r);
    }));
  } catch (err) { await caches.delete(GAME); throw err; }
})()));

// Only this game's own old copies go: other sites on the same address keep theirs.
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('mechawar-') && k !== GAME && k !== FONTS) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('message', e => { if (e.data === 'use') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET') return;
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
    e.respondWith((async () => {
      const c = await caches.open(FONTS), hit = await c.match(q.url); if (hit) return hit;
      const r = await fetch(q); if (r.ok) await c.put(q.url, r.clone()); return r;
    })());
    return;
  }
  if (!q.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(GAME), hit = await c.match(q.mode === 'navigate' ? at('index.html') : u.origin + u.pathname);
    return hit || fetch(q);
  })());
});
