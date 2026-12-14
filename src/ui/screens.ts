// Drawings for the base screens, all built from game data: the theatre map behind the mission list,
// the small battlefield preview, the suit figure in the hangar and the slot icons. Placeholders until real art exists.
import { H, RNG, W } from '../core/config';
import type { Terrain } from '../sim/terrain';

interface Blob { x: number; y: number; r: number; d: string; d2: string }
const MW = 1000, MH = 600;
function land(seed: number): Blob[] {
  const r = new RNG(seed ^ 0x7a11), out: Blob[] = [];
  const spots = [[540, 370, 250], [760, 200, 150], [240, 430, 150], [860, 470, 110], [420, 150, 90], [120, 190, 70]];
  for (const [bx, by, br] of spots) {
    const x = bx + r.range(-40, 40), y = by + r.range(-30, 30), rad = br * r.range(0.85, 1.15), n = 16, pts: number[][] = [], in2: number[][] = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, k = r.range(0.62, 1.2); pts.push([x + Math.cos(a) * rad * k * 1.15, y + Math.sin(a) * rad * k * 0.8]); in2.push([x + Math.cos(a) * rad * k * 0.75, y + Math.sin(a) * rad * k * 0.52]); }
    const path = (p: number[][]) => { let d = ''; for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; d += i ? `Q${a[0].toFixed(0)} ${a[1].toFixed(0)} ${mx.toFixed(0)} ${my.toFixed(0)}` : `M${mx.toFixed(0)} ${my.toFixed(0)}`; } const a = p[0], b = p[1]; return d + `Q${a[0].toFixed(0)} ${a[1].toFixed(0)} ${((a[0] + b[0]) / 2).toFixed(0)} ${((a[1] + b[1]) / 2).toFixed(0)}Z`; };
    out.push({ x, y, r: rad, d: path(pts), d2: path(in2) });
  }
  return out;
}
/** Where a mission sits on the theatre map. Fixed by the mission's own seed; kept clear of the list in the top-left corner. */
export function missionSpot(campSeed: number, missionSeed: number): { x: number; y: number; sector: string } {
  const L = land(campSeed), r = new RNG(missionSeed ^ 0x3c3c); let x = 600, y = 380;
  for (let i = 0; i < 40; i++) {
    const low = r.chance(0.65); x = low ? r.range(200, 790) : r.range(540, 790); y = low ? r.range(300, 500) : r.range(130, 290);
    if (L.some(b => Math.hypot((x - b.x) / 1.15, (y - b.y) / 0.8) < b.r * 0.6)) break;
  }
  return { x, y, sector: `${'ABCDEFGHIJ'[Math.min(9, Math.floor(x / 100))]}-${Math.floor(y / 100) + 1}` };
}
export function theatre(campSeed: number, marks: { id: string; x: number; y: number; label: string; sel: boolean }[]): string {
  const L = land(campSeed); let g = '';
  for (let x = 100; x < MW; x += 100) g += `<line class="gl" x1="${x}" y1="0" x2="${x}" y2="${MH}"/><text class="gt" x="${x - 50}" y="${MH - 8}" text-anchor="middle">${'ABCDEFGHIJ'[x / 100 - 1]}</text>`;
  g += `<text class="gt" x="950" y="${MH - 8}" text-anchor="middle">J</text>`;
  for (let y = 100; y <= MH; y += 100) g += `${y < MH ? `<line class="gl" x1="0" y1="${y}" x2="${MW}" y2="${y}"/>` : ''}<text class="gt" x="${MW - 10}" y="${y - 46}" text-anchor="end">${y / 100}</text>`;
  const sel = marks.find(m => m.sel);
  return `<svg viewBox="0 0 ${MW} ${MH}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Theatre map with ${marks.length} mission markers">${g}
    ${L.map(b => `<path class="land" d="${b.d}"/><path class="land2" d="${b.d2}"/>`).join('')}
    ${sel ? `<line class="xh" x1="${sel.x.toFixed(0)}" y1="0" x2="${sel.x.toFixed(0)}" y2="${MH}"/><line class="xh" x1="0" y1="${sel.y.toFixed(0)}" x2="${MW}" y2="${sel.y.toFixed(0)}"/>` : ''}
    ${marks.map(m => `<g class="mk ${m.sel ? 'sel' : ''}" data-a="msel" data-v="${m.id}" transform="translate(${m.x.toFixed(0)} ${m.y.toFixed(0)})"><rect x="-22" y="-22" width="44" height="44" fill="transparent" stroke="none"/><rect class="b" x="-9" y="-9" width="18" height="18"/><rect class="c" x="-3" y="-3" width="6" height="6"/>${m.sel ? `<path class="br" d="M-17 -10V-17H-10M10 -17H17V-10M17 10V17H10M-10 17H-17V10"/>` : ''}<text x="0" y="${m.y > 520 ? -24 : 34}" text-anchor="middle">${m.label}</text></g>`).join('')}</svg>`;
}
/** The real battlefield for a mission, drawn small: same seed, same hills, water, woods and buildings as the fight. */
export function fieldPreview(T: Terrain): string {
  const c = (cls: string, a: number[][]) => a.map(q => `<circle class="${cls}" cx="${q[0].toFixed(0)}" cy="${q[1].toFixed(0)}" r="${q[2].toFixed(0)}"/>`).join('');
  return `<svg class="field" viewBox="0 0 ${W} ${H}" role="img" aria-label="Battlefield preview"><rect class="fg" width="${W}" height="${H}"/>
    ${c('fh', T.hills)}${c('fh', T.hills.map(h => [h[0], h[1], h[2] * 0.55]))}${c('fw', T.water)}${c('ff', T.forests)}${T.blds.map(b => `<rect class="fb" x="${b[0]}" y="${b[1]}" width="${b[2]}" height="${b[3]}"/>`).join('')}
    <path class="fs own" d="M40 ${H / 2 - 16}h54l14 16l-14 16h-54z"/><path class="fs foe" d="M${W - 40} ${H / 2 - 16}h-54l-14 16l14 16h54z"/></svg>`;
}
/** Placeholder suit figure, front view. `hl` is the slot to light up; `fit` says which optional parts are mounted. A `portrait-*` sprite replaces it. */
export function suitFigure(col: string, hl: string, lineage: string, gen: number, fit: { w2: boolean; bp: boolean }): string {
  const sx = lineage === 'fortress' ? 1.14 : lineage === 'raider' || lineage === 'blade' ? 0.94 : 1, k = (s: string) => (hl === s ? ' hl' : '');
  return `<svg class="fig" viewBox="0 0 200 250" style="--suit:${col}" role="img" aria-label="Suit figure"><g transform="translate(100 0) scale(${sx} 1) translate(-100 0)">
    <g class="pt p2${k('bp')}${fit.bp ? '' : ' off'}"><path d="M58 40h20v48h-20z"/><path d="M122 40h20v48h-20z"/><path d="M60 88h16l-3 12h-10z"/><path d="M124 88h16l-3 12h-10z"/></g>
    <g class="pt${k('legs')}"><path d="M72 140h24l-2 50h-24z"/><path d="M68 192h28l2 44h-36z"/><path d="M104 140h24l2 50h-24z"/><path d="M104 192h28l6 44h-36z"/></g>
    <g class="pt p2"><path d="M38 60l26-2l-2 34l-26-4z"/><path d="M162 60l-26-2l2 34l26-4z"/>${gen >= 2 ? '<path d="M38 60l-10-14l18 10z"/><path d="M162 60l10-14l-18 10z"/>' : ''}${gen >= 3 ? '<path d="M36 74l-12-4l12 14z"/><path d="M164 74l12-4l-12 14z"/>' : ''}</g>
    <g class="pt"><path d="M40 92l18 2l-2 34h-14z"/><path d="M38 130h20v40h-18z"/><path d="M160 92l-18 2l2 34h14z"/><path d="M162 130h-20v40h18z"/></g>
    <g class="pt"><path d="M66 62h68l6 38l-18 38h-44l-18-38z"/></g>
    <g class="pt p3${k('gen')}"><path d="M100 82l14 8v16l-14 8l-14-8v-16z"/></g>
    <g class="pt${k('head')}"><path d="M86 30h28l4 18l-8 12h-20l-8-12z"/><path class="vis" d="M88 40h24v5h-24z"/></g>
    <g class="pt p3${k('w1')}"><path d="M20 112h10v104h-10z"/><path d="M16 150h18v16h-18z"/><path d="M22 96h6v16h-6z"/></g>
    ${fit.w2 ? `<g class="pt p3${k('w2')}"><path d="M168 56l6 0l-2 116h-3z"/><path d="M164 172h13v6h-13z"/></g>` : ''}</g></svg>`;
}
const ic = (d: string) => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
export const SLOT_ICON: Record<string, string> = {
  w1: ic('M2 10h15v-2h3v2h2v3h-9l-2 5h-4l1-5h-6z'), w2: ic('M19 2l3 3l-12 12l-3-3zM6 15l3 3l-3 4l-4-4z'),
  head: ic('M7 4h10l3 7l-3 8h-10l-3-8zM7 10v3h10v-3z'), gen: ic('M13 2l-8 12h6l-2 8l10-13h-6z'),
  legs: ic('M5 3h6l-1 9h-5zM4 13h7l1 8h-9zM13 3h6v9h-5zM13 13h7l1 8h-9z'), bp: ic('M6 3h12v12h-12zM7 16h4l-1 5h-2zM13 16h4l-1 5h-2z'),
};
