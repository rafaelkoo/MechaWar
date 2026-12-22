// Playing without a connection: the service worker (written at build time, see vite.config.ts) keeps the whole game on the device.
// A new version downloads in the background and takes over when the game is next opened, never in the middle of play.

type InstallPrompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
export const offline = { state: 'wait' as 'wait' | 'ready' | 'fail' | 'none', update: false, kept: false, prompt: null as InstallPrompt | null };
let reg: ServiceWorkerRegistration | null = null, touched = false, swapping = false;

export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/** Move to the version that is waiting: the page loads again as soon as it is in charge. */
export function useUpdate() { swapping = true; if (reg?.waiting) reg.waiting.postMessage('use'); else location.reload(); }

/** Fonts come from Google: ask for the ones this page has used once more, now through the worker, which keeps them. */
function keepFonts() {
  for (const e of performance.getEntriesByType('resource')) if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(e.name)) fetch(e.name).catch(() => { /* offline, or blocked: the system font is used */ });
}

/** Start it. `changed` redraws the page showing the state; `news` is called when a new version waits and the player is already doing something. */
export async function startOffline(changed: () => void, news: () => void) {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); offline.prompt = e as InstallPrompt; changed(); });
  addEventListener('appinstalled', () => { offline.prompt = null; changed(); });
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) { offline.state = 'none'; return; }
  addEventListener('pointerdown', () => { touched = true; }, { once: true, capture: true });
  addEventListener('keydown', () => { touched = true; }, { once: true, capture: true });
  const sw = navigator.serviceWorker;
  sw.addEventListener('controllerchange', () => { if (swapping) location.reload(); });
  const waiting = () => { if (!sw.controller) return; offline.update = true; if (!touched) useUpdate(); else { changed(); news(); } };
  try {
    const r = reg = await sw.register('./sw.js');
    if (r.waiting) waiting();
    r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => {
      if (w.state === 'installed' && sw.controller) waiting();
      if (w.state === 'redundant' && !r.active) { offline.state = 'fail'; changed(); }
    }); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => { /* offline */ }); });
    await sw.ready;
    offline.state = 'ready';
    offline.kept = await navigator.storage?.persist?.().catch(() => false) ?? false; // ask the browser not to clear saves and the game when space runs low
    changed();
    setTimeout(keepFonts, 1500);
  } catch { offline.state = 'fail'; changed(); }
}

export async function install() { const p = offline.prompt; if (!p) return; offline.prompt = null; await p.prompt(); await p.userChoice; }
