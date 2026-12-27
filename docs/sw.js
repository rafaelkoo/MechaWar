// Written by the build (vite.config.ts) from src/sw.template.js. Do not edit docs/sw.js by hand.
const V = "ffbaae552ade", GAME = 'mechawar-' + V, FONTS = 'mechawar-fonts';
const FILES = ["assets/app.js","assets/bay.jpg","assets/blade.jpg","assets/body-general.webp","assets/bp-bit.jpg","assets/bp-bom.jpg","assets/bp-drn.jpg","assets/bp-fin.jpg","assets/bp-fng.jpg","assets/bp-grd.jpg","assets/bp-map.jpg","assets/bp-mis.jpg","assets/bp-rep.jpg","assets/bp-sat.jpg","assets/bp-shd.jpg","assets/bp-swd.jpg","assets/bp-tal.jpg","assets/bp-thr.jpg","assets/bp-thr.webp","assets/bp-vol.jpg","assets/bp-wir.jpg","assets/building.webp","assets/forest.webp","assets/fortress.jpg","assets/general.jpg","assets/ground-junk.jpg","assets/ground.jpg","assets/hero-blade.webp","assets/hero-fortress.webp","assets/hero-general.webp","assets/hero-marksman.webp","assets/hero-multilock.webp","assets/hero-raider.webp","assets/hill.webp","assets/index.css","assets/legend-beast.jpg","assets/legend-eye.jpg","assets/legend-fist.jpg","assets/legend-ghost.jpg","assets/legend-knight.jpg","assets/legend-mask.jpg","assets/legend-mirror.jpg","assets/legend-moon.jpg","assets/legend-moth.jpg","assets/legend-phantom.jpg","assets/legend-prophet.jpg","assets/legend-psycho.jpg","assets/legend-raiser.jpg","assets/legend-rider.jpg","assets/legend-saint.jpg","assets/legend-wing.jpg","assets/legend-witch.jpg","assets/legend-wolf.jpg","assets/marksman.jpg","assets/multilock.jpg","assets/part-gen.jpg","assets/part-head.jpg","assets/part-legs.jpg","assets/pile.webp","assets/raider.jpg","assets/ship-arb.webp","assets/ship-f0.webp","assets/ship-f1.webp","assets/suit-A.webp","assets/suit-B.webp","assets/suit-H.webp","assets/suit-M.webp","assets/suit-S.webp","assets/suit-T.webp","assets/turret.webp","assets/w-art.jpg","assets/w-axe.jpg","assets/w-bazooka.jpg","assets/w-claw.jpg","assets/w-gat.jpg","assets/w-gsw.jpg","assets/w-knife.jpg","assets/w-lbc.jpg","assets/w-lnc.jpg","assets/w-mg.jpg","assets/w-mlr.jpg","assets/w-rifle.jpg","assets/w-rifle.webp","assets/w-rlg.jpg","assets/w-saber.jpg","assets/w-saber.webp","assets/w-sct.jpg","assets/w-snp.jpg","assets/w-twn.jpg","assets/w-whp.jpg","assets/water.webp","favicon.svg","icon-192.png","icon-512.png","icon-mask.png","index.html","manifest.webmanifest"];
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
