/**
 * On a phone, no text smaller than 12 px: small labels sized for a desk screen are raised to 12 px after each redraw.
 * (UI UX Pro Max: text must stay readable on every device; 12 px is the floor for labels, body text is larger.)
 */
const FLOOR = 12;
export function floorText(root: ParentNode) {
  if (!matchMedia('(max-width:700px)').matches) return;
  for (const e of root.querySelectorAll<HTMLElement>('i,em,small,b,span,button,label,div,p,select,textarea,strong')) {
    if (!e.firstChild || e.closest('svg')) continue;
    let own = false; for (const n of e.childNodes) if (n.nodeType === 3 && n.textContent!.trim()) { own = true; break; }
    if (!own && e.tagName !== 'SELECT' && e.tagName !== 'TEXTAREA') continue;
    if (parseFloat(getComputedStyle(e).fontSize) < FLOOR) e.style.fontSize = `${FLOOR}px`;
  }
}
