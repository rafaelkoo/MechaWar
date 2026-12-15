// Information on hover (mouse), on focus (keyboard) and on press-and-hold or tap (touch) for anything carrying data-tip.
// data-tip holds English lines separated by line breaks: the first is the heading. They are translated when shown.
import { tr } from './i18n';

let box: HTMLDivElement | null = null, cur: HTMLElement | null = null, holdT = 0, hideT = 0;
const find = (t: EventTarget | null) => (t instanceof Element ? (t.closest('[data-tip]') as HTMLElement | null) : null);

export function hideTip() {
  clearTimeout(holdT); clearTimeout(hideT);
  if (cur) cur.removeAttribute('aria-describedby');
  cur = null; if (box) box.hidden = true;
}
function show(el: HTMLElement) {
  const raw = el.dataset.tip; if (!raw) return;
  clearTimeout(hideT);
  if (!box) { box = document.createElement('div'); box.className = 'tipbox'; box.id = 'tipbox'; box.setAttribute('role', 'tooltip'); document.body.appendChild(box); }
  const [head, ...rest] = raw.split('\n');
  box.textContent = '';
  const b = document.createElement('b'); b.textContent = tr(head); box.appendChild(b);
  for (const l of rest) { const s = document.createElement('span'); s.textContent = tr(l); box.appendChild(s); }
  if (cur && cur !== el) cur.removeAttribute('aria-describedby');
  cur = el; el.setAttribute('aria-describedby', 'tipbox'); box.hidden = false;
  const r = el.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight;
  const x = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8));
  let y = r.top - h - 8; if (y < 8) y = Math.min(r.bottom + 8, innerHeight - h - 8);
  box.style.left = `${Math.round(x)}px`; box.style.top = `${Math.round(Math.max(8, y))}px`;
}
export function initTips() {
  document.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const el = find(e.target); if (el === cur) return; hideTip(); if (el) show(el); });
  document.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; const el = find(e.target); hideTip(); if (el) holdT = window.setTimeout(() => show(el), 260); });
  for (const ev of ['pointerup', 'pointercancel'] as const) document.addEventListener(ev, e => { if (e.pointerType === 'mouse') return; clearTimeout(holdT); if (cur) { clearTimeout(hideT); hideT = window.setTimeout(hideTip, 3500); } });
  document.addEventListener('focusin', e => { const el = find(e.target); if (el && el.matches(':focus-visible')) show(el); });
  document.addEventListener('focusout', e => { if (find(e.target) === cur) hideTip(); });
  document.addEventListener('scroll', () => hideTip(), true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
  document.addEventListener('contextmenu', e => { if (find(e.target) && (e as PointerEvent).pointerType !== 'mouse') e.preventDefault(); });
}
