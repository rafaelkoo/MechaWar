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
/** What is fitted, so the figure can show it. */
export interface Fit { w1: string; w1t: number; w2: string; w2t: number; bp: string; head: number; gen: number; legs: number }
// Hand weapons, drawn for the hand on the viewer's left (grip near x 25, y 158). The other hand mirrors them. `bm` = beam, `ht` = heated edge.
const WEAPON_ART: Record<string, string> = {
  rifle: '<path d="M22 84h6v24h-6z"/><path d="M19 108h12v68h-12z"/><path d="M31 120h5v20h-5z"/><path d="M21 176h8v20h-8z"/>',
  mg: '<path d="M23 104h4v22h-4z"/><path d="M18 126h14v46h-14z"/><path d="M32 140h9v18h-9z"/><path d="M21 172h8v12h-8z"/>',
  gat: '<path d="M16 96h5v54h-5z"/><path d="M22.5 92h5v58h-5z"/><path d="M29 96h5v54h-5z"/><path d="M14 150h22v36h-22z"/><path d="M36 160h9v24h-9z"/>',
  bazooka: '<path d="M11 56h26v10h-26z"/><path d="M14 66h20v122h-20z"/><path d="M12 188h24v8h-24z"/><path d="M34 138h7v22h-7z"/>',
  snp: '<path d="M23 36h4v84h-4z"/><path d="M21 30h8v8h-8z"/><path d="M20 120h10v58h-10z"/><path d="M30 106h5v42h-5z"/><path d="M21 178h8v26h-8z"/>',
  art: '<path d="M15 42h20v14h-20z"/><path d="M18 56h14v76h-14z"/><path d="M12 132h26v54h-26z"/><path d="M16 186h18v10h-18z"/>',
  mlr: '<path d="M13 100h24v72h-24z"/><path class="ht" d="M15 90h9v10h-9z"/><path class="ht" d="M26 90h9v10h-9z"/><path d="M15 112h9v6h-9z"/><path d="M26 112h9v6h-9z"/><path d="M37 126h6v20h-6z"/><path d="M21 172h8v18h-8z"/>',
  saber: '<path class="bm" d="M23 150l1-100h2l1 100z"/><path d="M21 150h8v6h-8z"/><path d="M22 156h6v16h-6z"/>',
  axe: '<path d="M23 66h4v128h-4z"/><path class="ht" d="M23 72l-19-8l-4 30l23 6z"/><path d="M27 76h6v18h-6z"/>',
  claw: '<path d="M20 146h12v22h-12z"/><path class="ht" d="M19 168l3 34l3-34z"/><path class="ht" d="M24 168l3 38l3-38z"/><path class="ht" d="M29 168l3 34l3-34z"/>',
};
/** Placeholder suit figure, front view. It shows what is fitted: each weapon type, each backpack and the part marks look different. `hl` is the slot to light up. A `portrait-*` sprite replaces it. */
export function suitFigure(col: string, hl: string, lineage: string, gen: number, fit: Fit): string {
  const sx = lineage === 'fortress' ? 1.14 : lineage === 'raider' || lineage === 'blade' ? 0.94 : 1, k = (s: string) => (hl === s ? ' hl' : '');
  const marks = (t: number, y: number) => Array.from({ length: Math.max(0, t - 1) }, (_, i) => `<path class="mk2" d="M19 ${y + i * 7}h12v3h-12z"/>`).join('');
  const weapon = (id: string, t: number, slot: string, right: boolean) => (id && WEAPON_ART[id] ? `<g class="pt p3${k(slot)}" ${right ? 'transform="translate(200 0) scale(-1 1)"' : ''}>${WEAPON_ART[id]}${marks(t, 160)}</g>` : '');
  const bp: Record<string, string> = {
    thr: '<path d="M54 36h24v52h-24z"/><path d="M122 36h24v52h-24z"/><path d="M56 88h20l-4 16h-12z"/><path d="M124 88h20l-4 16h-12z"/><path class="bm" d="M61 104h10l-5 14z"/><path class="bm" d="M129 104h10l-5 14z"/>',
    mis: '<path d="M50 22h30v40h-30z"/><path d="M120 22h30v40h-30z"/><path class="ht" d="M54 22l5-10l5 10z"/><path class="ht" d="M66 22l5-10l5 10z"/><path class="ht" d="M124 22l5-10l5 10z"/><path class="ht" d="M136 22l5-10l5 10z"/>',
    rep: '<path d="M56 40h22v46h-22z"/><path d="M122 40h22v46h-22z"/><path class="bm" d="M129 52h8v8h8v6h-8v8h-8v-8h-8v-6h8z" transform="translate(2 0) scale(.78) translate(36 16)"/>',
    shd: '<path d="M58 40h20v48h-20z"/><path d="M122 40h20v48h-20z"/>',
    drn: '<path d="M54 34h22v50h-22z"/><path d="M124 34h22v50h-22z"/><path class="bm" d="M38 16l7 10l-7 10l-7-10z"/><path class="bm" d="M162 16l7 10l-7 10l-7-10z"/><path class="bm" d="M65 4l6 9l-6 9l-6-9z"/><path class="bm" d="M135 4l6 9l-6 9l-6-9z"/>',
    fng: '<path d="M54 34h22v50h-22z"/><path d="M124 34h22v50h-22z"/><path class="bm" d="M38 16l7 10l-7 10l-7-10z"/><path class="bm" d="M162 16l7 10l-7 10l-7-10z"/><path class="bm" d="M65 4l6 9l-6 9l-6-9z"/><path class="bm" d="M135 4l6 9l-6 9l-6-9z"/>',
    bit: '<path d="M54 34h22v50h-22z"/><path d="M124 34h22v50h-22z"/><path class="bm" d="M38 16l7 10l-7 10l-7-10z"/><path class="bm" d="M162 16l7 10l-7 10l-7-10z"/><path class="bm" d="M65 4l6 9l-6 9l-6-9z"/><path class="bm" d="M135 4l6 9l-6 9l-6-9z"/><path class="bm" d="M100 0l6 9l-6 9l-6-9z"/>',
    grd: '<path d="M56 36h20v46h-20z"/><path d="M124 36h20v46h-20z"/><path class="bm" d="M22 70l10-6v22l-10 6z"/><path class="bm" d="M178 70l-10-6v22l10 6z"/><path class="bm" d="M90 2h20l-4 12h-12z"/>',
    tal: '<path d="M92 60h16v40h-16z"/><path d="M98 100h4l10 70h-4z"/><path class="ht" d="M106 168l14 26l-22-12z"/>',
  };
  const shield = fit.bp === 'shd' ? `<g class="pt p3${k('bp')}"><path d="M146 92l40-6l4 84l-22 30l-22-26z"/><path class="mk2" d="M160 106h14v52h-14z"/><path class="vis" d="M164 120h6v18h-6z"/></g>` : '';
  const head = `<path d="M86 30h28l4 18l-8 12h-20l-8-12z"/><rect x="95" y="20" width="10" height="10"/><path class="vis" d="M88 40h9v4h-9zM103 40h9v4h-9z"/><path class="mk2" d="M100 32l-26 -14l4 8l22 10zM100 32l26 -14l-4 8l-22 10z"/>${fit.head >= 2 ? '<path d="M116 12h4v30h-4z"/>' : ''}${fit.head >= 3 ? '<path d="M80 18h4v24h-4z"/><path class="vis" d="M92 49h16v3h-16z"/>' : ''}`;
  const legs = `<path d="M72 140h24l-2 50h-24z"/><path d="M68 192h28l2 44h-36z"/><path d="M104 140h24l2 50h-24z"/><path d="M104 192h28l6 44h-36z"/>${fit.legs >= 2 ? '<path d="M62 196l-8 6v22l8 4z"/><path d="M138 196l8 6v22l-8 4z"/>' : ''}${fit.legs >= 3 ? '<path class="bm" d="M54 224h8l-3 12z"/><path class="bm" d="M138 224h8l-5 12z"/>' : ''}`;
  const core = `<path d="M100 82l14 8v16l-14 8l-14-8v-16z"/><path class="mk2" d="M74 72h14v10h-14zM112 72h14v10h-14z"/><path class="mk2" d="M94 120h12l-6 12z"/>${fit.gen >= 2 ? '<path class="vis" d="M100 89l8 4.5v9l-8 4.5l-8-4.5v-9z"/>' : ''}${fit.gen >= 3 ? '<path d="M100 94l4 2v4l-4 2l-4-2v-4z"/>' : ''}`;
  return `<svg class="fig" viewBox="0 0 200 250" style="--suit:${col}" role="img" aria-label="Suit figure"><g transform="translate(100 0) scale(${sx} 1) translate(-100 0)">
    <g class="pt p2${k('bp')}${fit.bp ? '' : ' off'}">${bp[fit.bp] ?? '<path d="M58 40h20v48h-20z"/><path d="M122 40h20v48h-20z"/>'}</g>
    <g class="pt${k('legs')}">${legs}</g>
    <g class="pt p2"><path d="M38 60l26-2l-2 34l-26-4z"/><path d="M162 60l-26-2l2 34l26-4z"/>${gen >= 2 ? '<path d="M38 60l-10-14l18 10z"/><path d="M162 60l10-14l-18 10z"/>' : ''}${gen >= 3 ? '<path d="M36 74l-12-4l12 14z"/><path d="M164 74l12-4l-12 14z"/>' : ''}</g>
    <g class="pt"><path d="M40 92l18 2l-2 34h-14z"/><path d="M38 130h20v40h-18z"/><path d="M160 92l-18 2l2 34h14z"/><path d="M162 130h-20v40h18z"/></g>
    <g class="pt"><path d="M66 62h68l6 38l-18 38h-44l-18-38z"/></g>
    <g class="pt p3${k('gen')}">${core}</g>
    <g class="pt${k('head')}">${head}</g>
    ${weapon(fit.w1, fit.w1t, 'w1', false)}${weapon(fit.w2, fit.w2t, 'w2', true)}${shield}</g></svg>`;
}
const ic = (d: string) => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
export const SLOT_ICON: Record<string, string> = {
  w1: ic('M2 10h15v-2h3v2h2v3h-9l-2 5h-4l1-5h-6z'), w2: ic('M19 2l3 3l-12 12l-3-3zM6 15l3 3l-3 4l-4-4z'),
  head: ic('M7 4h10l3 7l-3 8h-10l-3-8zM7 10v3h10v-3z'), gen: ic('M13 2l-8 12h6l-2 8l10-13h-6z'),
  legs: ic('M5 3h6l-1 9h-5zM4 13h7l1 8h-9zM13 3h6v9h-5zM13 13h7l1 8h-9z'), bp: ic('M6 3h12v12h-12zM7 16h4l-1 5h-2zM13 16h4l-1 5h-2z'),
};
SLOT_ICON.wm = SLOT_ICON.w2 ?? SLOT_ICON.w1; // the melee slot shows the weapon icon

/** Light added over a Hangar picture (blended, so it reads as glow and not as a drawing): what each generation adds, and remote pods hovering round the suit. Other gear shows in the strip below. */
export function suitOverlay(gen: number, bp: string): string {
  // pods: small lights in the gear's own colour, each with a short trail
  const spots: Record<string, [string, [number, number][]]> = {
    drn: ['#a5f3fc', [[30, 62], [170, 62], [24, 122], [176, 122]]],
    fng: ['#fca5a5', [[26, 50], [174, 50], [16, 98], [184, 98], [28, 146], [172, 146]]],
    bit: ['#c4b5fd', [[32, 38], [168, 38], [15, 86], [185, 86], [18, 136], [182, 136]]],
    bom: ['#fb923c', [[26, 72], [174, 72], [17, 122], [183, 122], [32, 166], [168, 166]]],
    vol: ['#93c5fd', [[24, 42], [176, 42], [12, 82], [188, 82], [12, 126], [188, 126], [28, 162], [172, 162]]],
    fin: ['#f0abfc', [[24, 48], [176, 48], [13, 98], [187, 98], [24, 146], [176, 146]]],
    swd: ['#86efac', [[28, 46], [172, 46], [15, 98], [185, 98], [28, 150], [172, 150]]],
    wir: ['#fcd34d', [[18, 128], [182, 128]]],
  };
  const [pc, pts] = spots[bp] ?? ['#fff', []];
  const pods = pts.map(([x, y], i) => { const s = x < 100 ? 1 : -1; return `<g class="ov-pod" style="animation-delay:${-i * 0.7}s"><path d="M${x} ${y}q${s * 9} ${9} ${s * 20} ${11}" stroke="${pc}" stroke-width="2.2" fill="none" opacity=".35" filter="url(#ovs)"/><circle cx="${x}" cy="${y}" r="7" fill="url(#ovp)"/><circle cx="${x}" cy="${y}" r="1.7" fill="#fff"/></g>`; }).join('');
  const feather = (m: number) => [[-38, 92, 5], [-14, 98, 6], [10, 88, 6], [32, 70, 5]].map(([a, l, w]) => `<path transform="translate(${100 + m * 12} 66) scale(${m} 1) rotate(${a})" d="M0 0Q${l * 0.5} ${-w * 1.7} ${l} 0Q${l * 0.5} ${w} 0 0z" fill="url(#ovw)"/>`).join('');
  const g = [
    gen >= 10 ? `<g class="ov-breathe" filter="url(#ovs)">${feather(1)}${feather(-1)}</g>` : '',
    gen >= 9 ? '<ellipse class="ov-breathe" cx="100" cy="40" rx="46" ry="40" fill="url(#ovh)"/>' : '',
    gen >= 8 ? '<ellipse cx="100" cy="82" rx="24" ry="26" fill="url(#ovn)"/>' : '',
    gen >= 4 ? '<ellipse cx="100" cy="188" rx="74" ry="10" fill="url(#ovf)"/>' : '',
    bp === 'grd' ? '<ellipse cx="100" cy="102" rx="84" ry="94" fill="url(#ovb)"/>' : '',
  ].join('');
  if (!g && !pods) return '';
  const rad = (id: string, col: string, a: number, mid = 0.4) => `<radialGradient id="${id}"><stop offset="0" stop-color="${col}" stop-opacity="${a}"/><stop offset="${mid}" stop-color="${col}" stop-opacity="${a * 0.45}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`;
  return `<svg class="sov" viewBox="0 0 200 200" aria-hidden="true"><defs>${rad('ovf', '#38bdf8', 0.55)}${rad('ovn', '#4ade80', 0.5)}${rad('ovh', '#fde68a', 0.5)}${rad('ovp', pc, 0.95, 0.3)}
    <radialGradient id="ovb"><stop offset=".78" stop-color="#7dd3fc" stop-opacity="0"/><stop offset=".95" stop-color="#7dd3fc" stop-opacity=".4"/><stop offset="1" stop-color="#7dd3fc" stop-opacity="0"/></radialGradient>
    <linearGradient id="ovw"><stop offset="0" stop-color="#fef3c7" stop-opacity="0"/><stop offset=".25" stop-color="#fef3c7" stop-opacity=".6"/><stop offset="1" stop-color="#7dd3fc" stop-opacity="0"/></linearGradient>
    <filter id="ovs" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6"/></filter></defs>${g}${pods}</svg>`;
}

/** A mothership seen from above, drawn by its parts (Mk 1 to 3 each). Set `stealth` for the Arbiters' twin-hull stealth carrier. */
export function shipFigure(lv: Record<string, number>, col: string, stealth = false): string {
  const h = lv.hull ?? 1, L = 124 + 28 * (h - 1), Wd = 34 + 7 * (h - 1), x0 = 100 - L / 2, cy = 60;
  const ne = lv.engine ?? 1, b = lv.beam ?? 0, ng = lv.guns ?? 1, nh = (lv.hangar ?? 1) + 1;
  if (stealth) {
    const hull = `<path class="sh-hull" d="M${x0} ${cy - 7}h${L - 22}l24 7l-24 7h-${L - 22}z"/><path class="sh-hull" d="M${x0 + 18} ${cy - Wd / 2 - 4}l24 -6h${L * 0.56}l14 10l-18 6h-${L * 0.58}zM${x0 + 18} ${cy + Wd / 2 + 4}l24 6h${L * 0.56}l14 -10l-18 -6h-${L * 0.58}z"/><path class="sh-deck" d="M${x0 + 26} ${cy - 4}h${L - 54}v8h-${L - 54}z"/>`;
    const wings = `<path class="sh-pod" d="M${x0 + 8} ${cy - 12}l-14 -18h20l14 18zM${x0 + 8} ${cy + 12}l-14 18h20l14 -18z"/>`;
    const pods = Array.from({ length: nh }, (_, i) => { const x = x0 + 24 + i * 20; return `<rect class="sh-pod" x="${x}" y="${cy - Wd / 2 - 2}" width="13" height="6" rx="1.5"/><rect class="sh-pod" x="${x}" y="${cy + Wd / 2 - 4}" width="13" height="6" rx="1.5"/>`; }).join('');
    const eng = Array.from({ length: ne }, (_, i) => { const y = cy + (i - (ne - 1) / 2) * (Wd * 0.55); return `<path class="sh-eng" d="M${x0 - 8} ${y - 4}h10v8h-10z"/><path class="sh-fire" d="M${x0 - 8} ${y - 2.5}l-${11 + 3 * ne} 2.5l${11 + 3 * ne} 2.5z"/>`; }).join('');
    const cannon = b ? `<path class="sh-gun" d="M${x0 + L - 26} ${cy - 2.5 - b * 0.6}h${28 + 9 * b}v${5 + b * 1.2}h-${28 + 9 * b}z"/><circle class="sh-glow" cx="${x0 + L + 2 + 9 * b}" cy="${cy}" r="${2.2 + b}"/>` : '';
    const turrets = Array.from({ length: 2 * ng }, (_, i) => { const x = x0 + 36 + (i % ng) * ((L - 70) / Math.max(1, ng)), y = cy + (i < ng ? -1 : 1) * (Wd / 2 - 2); return `<circle class="sh-tur" cx="${x}" cy="${y}" r="3.4"/>`; }).join('');
    const core = `<circle class="sh-glow" cx="${x0 + L * 0.42}" cy="${cy}" r="5.5"/>`;
    return `<svg class="shipfig" viewBox="0 0 200 120" style="--suit:${col}" role="img" aria-label="Stealth carrier seen from above">${eng}${wings}${pods}${hull}${core}${cannon}${turrets}</svg>`;
  }
  const arms = `<path class="sh-hull" d="M${x0 + L * 0.45} ${cy - Wd / 2 - 10}h${L * 0.52}l10 8h-${L * 0.56}zM${x0 + L * 0.45} ${cy + Wd / 2 + 10}h${L * 0.52}l10 -8h-${L * 0.56}z"/>`;
  const wings = `<path class="sh-pod" d="M${x0 + 18} ${cy - Wd / 2}l-12 -14h24l12 14zM${x0 + 18} ${cy + Wd / 2}l-12 14h24l12 -14z"/>`;
  const hull = `<path class="sh-hull" d="M${x0} ${cy - Wd / 2}h${L - 28}l28 ${Wd / 2}l-28 ${Wd / 2}h-${L - 28}z"/><path class="sh-deck" d="M${x0 + 16} ${cy - Wd / 4}h${L - 54}v${Wd / 2}h-${L - 54}z"/><rect class="sh-glow" x="${x0 + L * 0.36}" y="${cy - 5}" width="14" height="10" rx="2"/>`;
  const eng = Array.from({ length: ne }, (_, i) => { const y = cy + (i - (ne - 1) / 2) * (Wd / (ne + 1)) * 1.4; return `<path class="sh-eng" d="M${x0 - 10} ${y - 5}h10v10h-10z"/><path class="sh-fire" d="M${x0 - 10} ${y - 3}l-${9 + 3 * ne} 3l${9 + 3 * ne} 3z"/>`; }).join('');
  const cannon = b ? `<path class="sh-gun" d="M${x0 + L - 34} ${cy - 3 - b}h${34 + 10 * b}v${6 + 2 * b}h-${34 + 10 * b}z"/><circle class="sh-glow" cx="${x0 + L + 10 * b}" cy="${cy}" r="${2 + b}"/>` : '';
  const pods = Array.from({ length: nh }, (_, i) => { const x = x0 + 20 + i * 20; return `<path class="sh-pod" d="M${x} ${cy - Wd / 2 - 7}h14v7h-14z"/><path class="sh-pod" d="M${x} ${cy + Wd / 2}h14v7h-14z"/>`; }).join('');
  const turrets = Array.from({ length: 2 * ng }, (_, i) => { const x = x0 + 26 + (i % ng) * ((L - 60) / Math.max(1, ng)), y = cy + (i < ng ? -1 : 1) * (Wd / 2 - 6); return `<circle class="sh-tur" cx="${x}" cy="${y}" r="4"/>`; }).join('');
  return `<svg class="shipfig" viewBox="0 0 200 120" style="--suit:${col}" role="img" aria-label="Mothership seen from above">${eng}${wings}${pods}${arms}${hull}${cannon}${turrets}</svg>`;
}
