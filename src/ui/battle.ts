import { floorText } from './floor';
// Battle screen: draws the simulation on a canvas and turns mouse / touch input into orders.
// It only reads the Battle state and calls the order functions, so the renderer can be replaced later.
import { setNames, tr } from './i18n';
const PART_NAME: Record<string, string> = { armR: 'right arm', armL: 'left arm', legs: 'legs', head: 'main camera', pack: 'backpack' };
const STYLE_NAME: Record<Style, string> = { shooter: 'Style: Shooter', gunner: 'Style: Gunner', duelist: 'Style: Duelist', raider: 'Style: Raider', heavy: 'Style: Heavy', caster: 'Style: Remote fighter' };
import { HUMAN, DT, H, LINEAGES, RULES, SHIP, W, clamp, LIMITER, OVERDRIVE, odOf, RESONANCE, AWAKEN, SWARM, SWEEP, INFECT, WEAPONS, MAP, SAT } from '../core/config';
import type { BattleResult, Pursuit, Stance, Lineage } from '../core/types';
import { BLADE_POD, STYLES, type Style, objProgress, Battle, Prompt, Unit, active, alive, beginReturn, chargeBeam, d2, focusPen, heavyFire, launch, linePlan, locks, maxRange, nAlive, orderAttack, orderGuard, orderLine, orderMove, orderWithdraw, resolvePrompt, result, retreat, ship, slotsFree, startFight, step, targetable, useAbility, useLimiter, useOverdrive, useResonance, useSweep, cutAway, selfDestruct, neural, fireBeam, moveShip, useMap, useSat } from '../sim/battle';
import { esc } from './dom';
import { hangarArt } from './art';
import { tinted, SPRITE_LEN, drawSprite, sprite, tile } from './sprites';

/** The third force is drawn in its own colour whatever the two factions are. */
const THIRD_COL = { col: '#e879f9', dark: '#701a75' };
export interface BattleOpts { title: string; objective: string; colors: { col: string; dark: string }[]; onEnd: (r: BattleResult) => void; canRetreat: boolean; factions?: [number, number]; /** The player leads the Arbiters: their stealth carrier has its own picture. */ arb?: boolean }
const STANCES: [Stance, string][] = [['advance', 'Advance'], ['hold', 'Hold the line'], ['fallback', 'Fall back'], ['protect', 'Protect the ship'], ['objective', 'Take the objective'], ['allout', 'All-out attack']];
const fmt = (t: number) => `${(t / 60) | 0}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export function mountBattle(root: HTMLElement, G: Battle, o: BattleOpts): () => void {
  root.innerHTML = `<div class="bt"><canvas></canvas>
    <div class="top"><button data-b="pause">Pause</button><button data-b="speed">1×</button>
      <select data-b="stance" title="Order for AI-controlled units">${STANCES.map(s => `<option value="${s[0]}">${s[1]}</option>`).join('')}</select>
      <button data-b="aiall" title="Hand every unit to the AI, or take them all back">AI: mixed</button><span class="sep"></span><button data-b="box" title="Drag a box to select units">Box</button><button data-b="all" title="Select every unit">All</button>
      <span class="sep"></span><button data-b="rl" title="Rotate left (Q)">⟲</button><button data-b="rr" title="Rotate right (E)">⟳</button><button data-b="tilt" title="Tilt the view (T)">Tilt</button><button data-b="view" title="Reset the camera">Reset</button>
      <span class="sep"></span><button data-b="retreat">${G.type === 'scrap' ? 'End collection' : 'Retreat'}</button><button data-b="help" title="Controls and rules">?</button><div class="stat"></div></div>
    <div class="deploy"><b>Deployment.</b> Select units and click inside the marked zone to place them. Aces can wait inside the ship. <button data-b="start" class="go">Start battle</button></div>
    <button class="info-tab" data-b="infotab" title="Show or hide the unit details" aria-label="Unit details"><span aria-hidden="true"></span></button><div class="info"></div><div class="log"></div><div class="prompt hidden"></div><div class="cards"></div>
    <div class="ov help hidden"><div class="box"><h2>${esc(o.title)}</h2><p>${esc(o.objective)}</p>
      <h3>PC</h3><ul><li>Left click a unit or its card to select; drag to box-select; Shift adds.</li><li>Right click ground = move; right click enemy = attack; <b>right-drag</b> = formation line.</li><li>Space pause · R return to ship · F ability · C main cannon · G limiter release (Gen 6) · H overdrive (Gen 7) · J resonance field (Gen 10) · K sweep beam (Gen 10) · Q/E rotate · T tilt · wheel zoom · WASD pan · Ctrl+1–9 save group.</li></ul>
      <h3>Phone</h3><ul><li>Tap a unit or card to select; tap ground = move; tap enemy = attack.</li><li><b>Long-press then drag</b> = formation line. One finger pans, two fingers zoom and rotate.</li></ul>
      <h3>How it works</h3><ul><li>Each card is either under your orders or run by the AI. AI cards follow the army order in the top bar.</li><li>Aces dodge using <b>Focus</b>. When it runs low, send them back to the ship to rest (${SHIP.rest} s). An emergency landing is instant but can damage or wreck the suit.</li><li>Squads break and run when morale hits zero. Hits from the side and rear hurt more and scare them faster.</li><li>Units within ${SHIP.resupply} m of your ship rearm.</li><li>Units level up during the fight from what they do: ranged damage raises Shooting, close combat Melee, taking hits Toughness, avoided fire Reaction. The enemy's units do the same.</li><li>Melee squads and blade aces dash through the enemy: they run out the far side, striking everything they cross, then turn and come again. A dashing unit is harder to shoot.</li><li>Squads cannot shoot through a friendly squad in the way (artillery fires over; a squad on a hill fires over those below). Spread your line.</li><li>A suit with a Heavy shield can guard an ally: select it, press Guard, then pick the ally (or right click the ally). It stands in the line of fire and the shield takes the shots until it breaks. Weak-point hits go past a shield.</li><li>Support squads repair nearby suits and work on the nearest enemy every few seconds: jammed legs slow it, a jammed weapon stops its main gun, a flash shell lowers its aim. A flash blinds your own units too if they stand where it lands.</li><li>Two ways to take spoils. Destroy the enemy mothership while its squads are still fighting and every squad left on the field surrenders its suits to you. Destroy every enemy suit instead and the mothership surrenders and is sold. The less damage it has taken, the more it sells for.</li><li>The third force (drawn in magenta) belongs to neither army. When it breaks into a battle its aces attack whoever is nearest, yours or the enemy's, and the enemy fights them too. They leave when badly hurt. You can order attacks on them like on any enemy.</li></ul>
      <button data-b="closehelp" class="go">Close</button></div></div>
    <div class="ov end hidden"><div class="box" style="text-align:center"><h1></h1><p></p><button data-b="finish" class="go">Continue</button></div></div></div>`;
  setNames(G.U.map(u => u.name));
  const q = <T extends HTMLElement>(s: string) => root.querySelector(s) as T;
  /** The unit details panel folds away to a tab on the left: open on a wide screen, folded on a phone, until the player says otherwise. */
  let infoOpen = (() => { try { const v = localStorage.getItem('mechawar.info'); if (v) return v === '1'; } catch { /* no storage */ } return !matchMedia('(max-width:700px)').matches; })();
  const foldInfo = () => { q('.bt').classList.toggle('info-closed', !infoOpen); const t = q('.info-tab'); t.setAttribute('aria-expanded', String(infoOpen)); (t.firstElementChild as HTMLElement).textContent = infoOpen ? '◀' : '▶'; };
  foldInfo();
  const cv = q<HTMLCanvasElement>('canvas'), cx = cv.getContext('2d')!, ac = new AbortController(), sig = { signal: ac.signal };
  const sel = new Set<Unit>(), groups: Record<string, Unit[]> = {}, keys = new Set<string>();
  let DPR = 1, VW = 0, VH = 0, fitZ = 1, SY = 0, M = new DOMMatrix(), MI = new DOMMatrix(), paused = false, speed = 1, boxMode = false, guardPick = false, dead = false, done = false;
  const cam = { cx: W / 2, cy: H / 2, z: 1, rot: 0, tilt: 1 };
  /** The arena's show: the camera follows the duel until you move it, a move slows time and shakes the screen, suits leave a trail. */
  /** Overdrive afterimages: each burning suit's last positions. */
  const odTrail = new Map<number, { x: number; y: number; fx: number; fy: number }[]>();
  const show = { userAt: -1e9, slowTo: 0, shake: 0, shx: 0, shy: 0, flash: '', flashTo: 0, seen: new WeakSet<object>(), trail: new Map<number, { x: number; y: number }[]>(), off: new Map<number, { dx: number; dy: number; t: number }>(), said: new Map<number, number>() };
  /** G-type moves (the bare-handed fighter) get the full show; every other move is shown plainly. */
  const loud = (id: number) => G.byId.get(id)?.leg?.id === 'fist';
  const touched = () => { show.userAt = performance.now(); };
  let port = false; // tall screen: the map is turned a quarter so it fills the screen
  const frameCol = getComputedStyle(document.documentElement).getPropertyValue('--dim').trim() || '#8497aa';
  const fieldCol = getComputedStyle(document.documentElement).getPropertyValue('--field').trim() || '#0d1014';
  let LB: { x: number; y: number; w?: number; f?: number; s?: string; col: string; dy: number; a?: number }[] = [];
  const mineAll = () => G.U.filter(u => u.side === 0 && (u.type === 'sq' || u.type === 'hero'));
  const selList = () => [...sel].filter(u => active(u));
  const trees: number[][] = []; for (const f of G.terr.forests) for (let i = 0; i < f[2] * 0.8; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * f[2] * 0.9; trees.push([f[0] + Math.cos(a) * r, f[1] + Math.sin(a) * r, 2 + Math.random() * 2.5]); }

  /* ----- camera ----- */
  function resize() { DPR = window.devicePixelRatio || 1; VW = root.clientWidth || innerWidth; VH = root.clientHeight || innerHeight; cv.width = VW * DPR; cv.height = VH * DPR; fit(); }
  function fit() { const top = q('.top').offsetHeight + 4, bot = q('.cards').offsetHeight + 4; SY = top + (VH - top - bot) / 2; port = VH - top - bot > VW * 1.2; fitZ = (port ? Math.min(VW / H, (VH - top - bot) / W) : Math.min(VW / W, (VH - top - bot) / H)) * 0.98; cam.z = clamp(cam.z, fitZ * 0.6, fitZ * 6); }
  /** Your side is always nearest you: on the right of a wide screen, at the bottom of a tall one. */
  function resetView() { fit(); cam.z = fitZ; cam.cx = W / 2; cam.cy = H / 2; cam.rot = port ? -Math.PI / 2 : Math.PI; cam.tilt = 1; sync(); }
  function updM() { M = new DOMMatrix().translate(VW / 2 + show.shx, SY + show.shy).scale(1, cam.tilt).rotate((cam.rot * 180) / Math.PI).scale(cam.z).translate(-cam.cx, -cam.cy); MI = M.inverse(); }
  const toW = (sx: number, sy: number) => { updM(); const p = MI.transformPoint(new DOMPoint(sx, sy)); return { x: p.x, y: p.y }; };
  const toS = (x: number, y: number) => { const p = M.transformPoint(new DOMPoint(x, y)); return { x: p.x, y: p.y }; };
  const shiftTo = (w0: { x: number; y: number }, sx: number, sy: number) => { const w = toW(sx, sy); cam.cx += w0.x - w.x; cam.cy += w0.y - w.y; };
  function rotBy(d: number) { const c = toW(VW / 2, SY); cam.rot = Math.round((cam.rot + d) / (Math.PI / 4)) * (Math.PI / 4); shiftTo(c, VW / 2, SY); }

  /* ----- drawing ----- */
  function suit(x: number, y: number, fx: number, fy: number, r: number, fill: string, stroke: string) {
    const px = -fy, py = fx; cx.beginPath(); cx.moveTo(x + fx * r * 1.3, y + fy * r * 1.3); cx.lineTo(x - fx * r + px * r, y - fy * r + py * r); cx.lineTo(x - fx * r * 0.5, y - fy * r * 0.5); cx.lineTo(x - fx * r - px * r, y - fy * r - py * r); cx.closePath();
    cx.lineJoin = 'round'; cx.lineWidth = Math.min(1, r * cam.z * 0.3) * 2 / cam.z; cx.strokeStyle = stroke; cx.stroke(); cx.fillStyle = fill; cx.fill(); cx.lineJoin = 'miter'; // outline outside the colour, so small suits keep theirs
  }
  const bar = (x: number, y: number, w: number, f: number, col: string, dy: number) => LB.push({ x, y, w, f, col, dy });
  const lab = (x: number, y: number, s: string, col: string, dy: number, a = 1) => LB.push({ x, y, s: tr(s), col, dy, a });
  const ring = (x: number, y: number, r: number) => { cx.beginPath(); cx.arc(x, y, r, 0, 6.29); };
  let gest: any = null;
  function draw() {
    const T = G.terr, lw = 1 / cam.z;
    cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.fillStyle = fieldCol; cx.fillRect(0, 0, VW, VH);
    LB = []; updM(); cx.setTransform(M.a * DPR, M.b * DPR, M.c * DPR, M.d * DPR, M.e * DPR, M.f * DPR);
    const gim = G.type === 'scrap' ? sprite('ground-junk', 'ground') : sprite('ground'), gp = gim && tile(cx, gim, SPRITE_LEN.groundTile);
    cx.fillStyle = gp || (G.type === 'scrap' ? '#1d1a16' : '#131c19'); cx.fillRect(0, 0, W, H);
    if (gp) { cx.fillStyle = 'rgba(5,11,15,.42)'; cx.fillRect(0, 0, W, H); } // the ground picture stays in the background: units, bars and beams must stand out
    const round = (im: HTMLImageElement | null, c: number[]) => { if (im) cx.drawImage(im, c[0] - c[2], c[1] - c[2], c[2] * 2, c[2] * 2); return !!im; };
    const sHill = sprite('hill'), sWater = sprite('water'), sForest = sprite('forest'), sTree = sprite('tree'), sBld = sprite('building');
    cx.strokeStyle = 'rgba(150,190,230,.075)'; cx.lineWidth = lw; cx.beginPath(); for (let x = 0; x <= W; x += 60) { cx.moveTo(x, 0); cx.lineTo(x, H); } for (let y = 0; y <= H; y += 60) { cx.moveTo(0, y); cx.lineTo(W, y); } cx.stroke();
    { // map frame: corner brackets and edge ticks, like a tactical display
      const g = 7, L = 26; cx.strokeStyle = frameCol; cx.lineWidth = 1.5 * lw; cx.beginPath();
      for (const [x, y, sx, sy] of [[-g, -g, 1, 1], [W + g, -g, -1, 1], [-g, H + g, 1, -1], [W + g, H + g, -1, -1]]) { cx.moveTo(x + sx * L, y); cx.lineTo(x, y); cx.lineTo(x, y + sy * L); }
      for (let x = 60; x < W; x += 60) { const t = x % 300 ? 3 : 7; cx.moveTo(x, -g); cx.lineTo(x, -g - t); cx.moveTo(x, H + g); cx.lineTo(x, H + g + t); }
      for (let y = 60; y < H; y += 60) { const t = y % 300 ? 3 : 7; cx.moveTo(-g, y); cx.lineTo(-g - t, y); cx.moveTo(W + g, y); cx.lineTo(W + g + t, y); }
      cx.stroke();
    }
    for (const h of T.hills) { if (round(sHill, h)) continue; cx.fillStyle = 'rgba(214,170,84,.13)'; cx.strokeStyle = 'rgba(226,186,104,.5)'; cx.lineWidth = lw; ring(h[0], h[1], h[2]); cx.fill(); cx.stroke(); cx.fillStyle = 'rgba(214,170,84,.09)'; ring(h[0], h[1], h[2] * 0.66); cx.fill(); cx.stroke(); ring(h[0], h[1], h[2] * 0.33); cx.fill(); cx.stroke(); }
    for (const w of T.water) { if (round(sWater, w)) continue; cx.fillStyle = 'rgba(52,120,205,.30)'; ring(w[0], w[1], w[2]); cx.fill(); cx.strokeStyle = 'rgba(120,190,255,.65)'; cx.lineWidth = lw; cx.stroke(); cx.strokeStyle = 'rgba(120,190,255,.22)'; ring(w[0], w[1], w[2] * 0.7); cx.stroke(); }
    for (const f of T.forests) { if (round(sForest, f)) continue; cx.fillStyle = 'rgba(58,150,88,.17)'; ring(f[0], f[1], f[2]); cx.fill(); cx.strokeStyle = 'rgba(96,200,128,.4)'; cx.lineWidth = lw; cx.setLineDash([5 * lw, 4 * lw]); cx.stroke(); cx.setLineDash([]); }
    if (sTree && !sForest) for (const t of trees) cx.drawImage(sTree, t[0] - t[2] * 2, t[1] - t[2] * 2, t[2] * 4, t[2] * 4);
    else if (!sForest) { cx.fillStyle = 'rgba(96,200,128,.38)'; for (const t of trees) { ring(t[0], t[1], t[2]); cx.fill(); } }
    for (const b of T.blds) { if (sBld) { cx.drawImage(sBld, b[0], b[1], b[2], b[3]); cx.strokeStyle = 'rgba(147,167,188,.75)'; cx.lineWidth = lw; cx.strokeRect(b[0], b[1], b[2], b[3]); continue; } /* the outline shows what blocks shots */ cx.fillStyle = '#27323e'; cx.fillRect(b[0], b[1], b[2], b[3]); cx.strokeStyle = '#93a7bc'; cx.lineWidth = 1.2 * lw; cx.strokeRect(b[0], b[1], b[2], b[3]); cx.strokeStyle = 'rgba(147,167,188,.3)'; cx.lineWidth = lw; cx.strokeRect(b[0] + 3, b[1] + 3, b[2] - 6, b[3] - 6); }
    if (G.phase === 'deploy') { cx.fillStyle = 'rgba(250,204,21,.10)'; cx.strokeStyle = 'rgba(250,204,21,.7)'; cx.setLineDash([6 * lw, 6 * lw]); cx.fillRect(RULES.deploy[0], 10, RULES.deploy[1] - RULES.deploy[0], H - 20); cx.strokeRect(RULES.deploy[0], 10, RULES.deploy[1] - RULES.deploy[0], H - 20); cx.setLineDash([]); }
    for (const c of G.cps) {
      const col = c.owner === -1 ? '#e5e7eb' : o.colors[c.owner].col;
      cx.fillStyle = col + '22'; ring(c.x, c.y, RULES.capR); cx.fill(); cx.strokeStyle = col; cx.lineWidth = 2 * lw; cx.stroke();
      if (Math.abs(c.prog) < 1 && c.prog !== 0) { cx.strokeStyle = o.colors[c.prog > 0 ? 0 : 1].col; cx.lineWidth = 4 * lw; cx.beginPath(); cx.arc(c.x, c.y, RULES.capR - 4, -1.57, -1.57 + Math.abs(c.prog) * 6.28); cx.stroke(); }
      lab(c.x, c.y, c.owner === -1 ? 'OBJECTIVE' : c.owner === 0 ? 'HELD' : 'ENEMY HELD', col, 4);
    }
    const tick = performance.now();
    for (const p of G.piles) {
      if (p.taken) continue;
      const sp = sprite('pile');
      if (sp) { const len = Math.max(SPRITE_LEN.pile, 20 / cam.z); drawSprite(cx, sp, p.x, p.y, 1, 0, len); cx.strokeStyle = 'rgba(251,191,36,.8)'; cx.lineWidth = 1.3 * lw; ring(p.x, p.y, len * 0.56); cx.stroke(); } // ringed: it is what the player is looking for
      else { cx.fillStyle = '#8b7355'; cx.strokeStyle = '#2a2118'; cx.lineWidth = lw; cx.beginPath(); cx.moveTo(p.x, p.y - 5); cx.lineTo(p.x + 6, p.y + 1); cx.lineTo(p.x + 2, p.y + 5); cx.lineTo(p.x - 6, p.y + 3); cx.lineTo(p.x - 4, p.y - 3); cx.closePath(); cx.fill(); cx.stroke(); }
      if (p.glint) { cx.strokeStyle = `rgba(253,224,71,${0.5 + 0.5 * Math.sin(tick / 200)})`; cx.lineWidth = 2 * lw; ring(p.x, p.y, 9 + 2 * Math.sin(tick / 300)); cx.stroke(); }
      if (p.prog > 0) bar(p.x, p.y, 22, p.prog, '#fde047', -12);
    }
    const sl = selList();
    const s0vis = ship(G, 0);
    if (s0vis && G.phase === 'fight') { cx.strokeStyle = 'rgba(56,189,248,.16)'; cx.lineWidth = lw; cx.setLineDash([6 * lw, 4 * lw]); ring(s0vis.x, s0vis.y, SHIP.resupply); cx.stroke(); cx.setLineDash([]); }
    if (sl.length === 1 && G.phase === 'fight') {
      const u = sl[0]; cx.strokeStyle = 'rgba(250,204,21,.35)'; cx.lineWidth = lw; cx.setLineDash([4 * lw, 4 * lw]); ring(u.x, u.y, maxRange(u) + u.rad); cx.stroke(); cx.setLineDash([]);
      if (u.target && targetable(u.target) && u.target.vis[0]) {
        const t = u.target;
        cx.strokeStyle = 'rgba(250,204,21,.55)'; cx.lineWidth = 1.2 * lw; cx.setLineDash([5 * lw, 4 * lw]);
        cx.beginPath(); cx.moveTo(u.x, u.y); cx.lineTo(t.x, t.y); cx.stroke(); cx.setLineDash([]);
        cx.save(); cx.translate(t.x, t.y); cx.rotate(tick * 0.002);
        cx.strokeStyle = '#facc15'; cx.lineWidth = 1.4 * lw; const r = t.rad + 7; cx.strokeRect(-r, -r, r * 2, r * 2); cx.restore();
      }
    }
    const blink = ((tick / 300) | 0) % 2;
    for (const u of G.U) {
      if (!alive(u) || u.state === 'docked') continue;
      if (u.side !== 0 && !u.vis[0] && G.phase === 'fight') continue;
      if (u.side !== 0 && G.phase === 'deploy' && u.type !== 'ship') continue;
      const C = o.colors[u.side] ?? THIRD_COL, fac = u.side === 2 ? '-third' : `-f${(o.factions ?? [0, 1])[u.side]}`;
      if (u.type === 'ship' && G.swarm && u.side === 1) { // the swarm's core: a ring that pulses, sealed (grey) or open (yellow), with the breach progress
        const S = G.swarm, open = S.open, pulse = 1 + 0.06 * Math.sin(G.t * 3), r = u.rad * pulse;
        cx.beginPath(); cx.arc(u.x, u.y, r, 0, Math.PI * 2); cx.fillStyle = '#1e293b'; cx.fill(); cx.lineWidth = 3 * lw; cx.strokeStyle = open ? '#fde047' : '#94a3b8'; cx.stroke();
        cx.beginPath(); cx.arc(u.x, u.y, r * 0.55, 0, Math.PI * 2); cx.fillStyle = open ? '#fde04755' : '#47556988'; cx.fill();
        cx.setLineDash([4 * lw, 4 * lw]); cx.beginPath(); cx.arc(u.x, u.y, u.rad + SWARM.reach, 0, Math.PI * 2); cx.strokeStyle = open ? '#fde047aa' : '#94a3b855'; cx.lineWidth = 1.2 * lw; cx.stroke(); cx.setLineDash([]);
        if (open && S.prog > 0) { cx.beginPath(); cx.arc(u.x, u.y, u.rad + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, S.prog / SWARM.need)); cx.strokeStyle = '#4ade80'; cx.lineWidth = 4 * lw; cx.stroke(); }
        lab(u.x, u.y, open ? 'CORE OPEN' : 'CORE SEALED', '#e6edf3', -u.rad - 10);
      } else if (u.type === 'ship') {
        const lv = u.shipLv, hl = lv?.hull ?? 1, fx = u.fx, fy = u.fy, px = -fy, py = fx, L = 26 + 5 * hl, Wd = 11 + 2 * hl, own = (o.factions ?? [0, 1])[0], sp = u.side === 0 && o.arb ? sprite('ship-arb', 'ship' + fac, 'ship') : u.side === 2 ? sprite('ship-third', `ship-f${own}`, 'ship') : sprite('ship' + fac, 'ship');
        const P = (a: number, b: number) => [u.x + fx * a + px * b, u.y + fy * a + py * b] as const, poly = (pts: (readonly [number, number])[], fill: string) => { cx.beginPath(); cx.moveTo(...pts[0]); for (const q of pts.slice(1)) cx.lineTo(...q); cx.closePath(); cx.fillStyle = fill; cx.fill(); };
        if (!sp && lv) { // parts that show from above: engines at the stern, hangar pods on the sides, the cannon at the bow, defence turrets on the deck
          for (let i = 0; i < lv.engine; i++) { const b = (i - (lv.engine - 1) / 2) * 7; poly([P(-L - 4, b - 3), P(-L, b - 3), P(-L, b + 3), P(-L - 4, b + 3)], '#475569'); if (u.moving) poly([P(-L - 4, b - 2), P(-L - 9 - 2 * lv.engine, b), P(-L - 4, b + 2)], '#7dd3fc'); }
          for (let i = 0; i <= lv.hangar; i++) { const a = -L + 8 + i * 11; poly([P(a, Wd), P(a + 8, Wd), P(a + 8, Wd + 4), P(a, Wd + 4)], C.dark); poly([P(a, -Wd), P(a + 8, -Wd), P(a + 8, -Wd - 4), P(a, -Wd - 4)], C.dark); }
          if (lv.beam) poly([P(L - 6, -1.5 - lv.beam * 0.5), P(L + 14 + 5 * lv.beam, -1.5 - lv.beam * 0.5), P(L + 14 + 5 * lv.beam, 1.5 + lv.beam * 0.5), P(L - 6, 1.5 + lv.beam * 0.5)], u.bmCd <= 0 ? '#e0f2fe' : '#94a3b8');
        }
        if (sp) { // the picture, with what still changes in play: size by hull, engine flames, the cannon when it is ready, and a rim in the side's colour
          const len = SPRITE_LEN.ship * (0.9 + 0.1 * hl), S = len / 2;
          if (u.moving) for (let i = -1; i <= 1; i++) poly([P(-S + 3, i * 7 - 2.5), P(-S - 8 - 3 * (lv?.engine ?? 1), i * 7), P(-S + 3, i * 7 + 2.5)], '#7dd3fc');
          cx.shadowColor = C.col; cx.shadowBlur = 9 * DPR; drawSprite(cx, sp, u.x, u.y, fx, fy, len); drawSprite(cx, sp, u.x, u.y, fx, fy, len); cx.shadowBlur = 0; cx.shadowColor = 'transparent';
          if (lv?.beam && u.bmCd <= 0) { const [bx, by] = P(S - 4, 0); cx.fillStyle = '#e0f2fe'; ring(bx, by, 2 + 0.6 * lv.beam); cx.fill(); }
        }
        else { cx.beginPath(); cx.moveTo(u.x + fx * (L + 10), u.y + fy * (L + 10)); cx.lineTo(u.x + fx * L + px * Wd, u.y + fy * L + py * Wd); cx.lineTo(u.x - fx * L + px * Wd, u.y - fy * L + py * Wd); cx.lineTo(u.x - fx * L - px * Wd, u.y - fy * L - py * Wd); cx.lineTo(u.x + fx * L - px * Wd, u.y + fy * L - py * Wd); cx.closePath();
        cx.fillStyle = C.dark; cx.fill(); cx.strokeStyle = C.col; cx.lineWidth = 2 * lw; cx.stroke(); cx.fillStyle = C.col; cx.fillRect(u.x - 6, u.y - 6, 12, 12); if (lv) for (let i = 0; i < lv.guns * 2; i++) { const [tx, ty] = P(-L + 10 + (i % lv.guns) * ((2 * L - 20) / lv.guns), (i < lv.guns ? -1 : 1) * (Wd - 4)); cx.beginPath(); cx.arc(tx, ty, 2.2, 0, Math.PI * 2); cx.fillStyle = '#fde68a'; cx.fill(); } }
        bar(u.x, u.y, 50, u.hp / u.max, '#4ade80', -32); lab(u.x, u.y, u.side === 2 ? 'ENEMY SHIP 2' : u.side ? 'ENEMY SHIP' : 'YOUR SHIP', '#e6edf3', -36);
        if (u.bmCharge) {
          const { ang, range, width, t } = u.bmCharge, dx = Math.cos(ang), dy = Math.sin(ang);
          cx.save(); cx.translate(u.x, u.y); cx.rotate(ang);
          cx.fillStyle = u.side ? 'rgba(239,68,68,.18)' : 'rgba(56,189,248,.18)';
          cx.fillRect(0, -width / 2, range, width);
          cx.strokeStyle = u.side ? '#f87171' : '#facc15'; cx.lineWidth = 1.5 * lw; cx.setLineDash([8, 6]);
          cx.strokeRect(0, -width / 2, range, width); cx.setLineDash([]);
          cx.restore();
          lab(u.x + dx * 68, u.y + dy * 68, `CANNON ${t.toFixed(1)}s`, u.side ? '#fca5a5' : '#fde047', -10);
        }
      } else if (u.type === 'turret') {
        const sp = sprite('turret');
        if (sp) { const len = Math.max(SPRITE_LEN.turret, (u.awake ? 18 : 12) / cam.z); drawSprite(cx, sp, u.x, u.y, u.fx, u.fy, len); if (u.awake) { cx.strokeStyle = '#ef4444'; cx.lineWidth = 1.5 * lw; ring(u.x, u.y, len * 0.6); cx.stroke(); } }
        else { cx.fillStyle = u.awake ? '#ef4444' : '#6b7280'; cx.fillRect(u.x - 4, u.y - 4, 8, 8); cx.strokeStyle = '#111'; cx.lineWidth = lw; cx.strokeRect(u.x - 4, u.y - 4, 8, 8); }
        if (u.awake) bar(u.x, u.y, 18, u.hp / u.max, '#4ade80', -12);
      } else if (u.type === 'sq') {
        const fill = u.routing ? (blink ? '#9ca3af' : C.col) : C.col;
        if (sel.has(u)) { cx.strokeStyle = '#facc15'; cx.lineWidth = 1.5 * lw; ring(u.x, u.y, 20); cx.stroke(); }
        if (u.elite) { cx.strokeStyle = C.col + '55'; cx.lineWidth = lw; ring(u.x, u.y, u.aura); cx.stroke(); }
        const own = sprite(`suit-${u.kind}-g${u.gen}${fac}`, `suit-${u.kind}${fac}`), near = SPRITE_LEN.suit * cam.z >= 20 && !u.sw, sp = near ? own ?? sprite(`suit-${u.kind}-g${u.gen}`, `suit-${u.kind}`, 'suit') : null; // from afar the arrows show side and heading better than a 10 px picture; the swarm is not made of suits
        if (sp) { cx.globalAlpha = u.routing && blink ? 0.45 : 1; for (const s of u.suits) if (!s.dead) { const len = SPRITE_LEN.suit * Math.sqrt(sp.naturalWidth / sp.naturalHeight / 1.2); drawSprite(cx, own ?? tinted(sp, C.col, len * cam.z * DPR), s.x, s.y, u.fx, u.fy, len); } cx.globalAlpha = 1; }
        else for (const s of u.suits) if (!s.dead) suit(s.x, s.y, u.fx, u.fy, Math.max(3.2, 3.4 / cam.z), fill, '#0b0f14');
        bar(u.x, u.y, 24, nAlive(u) / 5, '#4ade80', -24); bar(u.x, u.y, 24, u.morale / 100, '#facc15', -20); if (u.inf > 0) bar(u.x, u.y, 24, u.inf / 100, '#c084fc', -16);
        const tag = u.routing ? 'ROUT' : u.hot ? 'HOT' : u.load.length >= u.cap && u.cap && G.piles.length ? 'FULL' : (u.elite ? '★' : '') + u.kind + (u.gen > 1 ? u.gen : '') + '›'.repeat(u.sqRank);
        if (cam.z > fitZ * 0.9 || u.routing) lab(u.x, u.y, tag, u.routing ? '#fca5a5' : '#e6edf3', -27);
      } else {
        if (G.arena) { const tr0 = show.trail.get(u.id); if (tr0 && tr0.length > 1) { cx.lineCap = 'round'; for (let i = 1; i < tr0.length; i++) { cx.globalAlpha = (i / tr0.length) * 0.5; cx.strokeStyle = u.leg ? u.leg.col : C.col; cx.lineWidth = (1 + (3 * i) / tr0.length) * lw; cx.beginPath(); cx.moveTo(tr0[i - 1].x, tr0[i - 1].y); cx.lineTo(tr0[i].x, tr0[i].y); cx.stroke(); } cx.globalAlpha = 1; cx.lineCap = 'butt'; }
          if (u.leg) { const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 260 + u.id); cx.strokeStyle = u.leg.col; cx.globalAlpha = u.leg.t > 0 ? 0.9 : 0.25 + 0.2 * pulse; cx.lineWidth = (u.leg.t > 0 ? 2.5 : 1.2) * lw; ring(u.x, u.y, 13 + (u.leg.t > 0 ? 3 * pulse : 0)); cx.stroke(); cx.globalAlpha = 1; } }
        if (sel.has(u)) { cx.strokeStyle = '#facc15'; cx.lineWidth = 1.5 * lw; ring(u.x, u.y, 11); cx.stroke(); }
        if (u.abOn || u.abT > 0) { cx.strokeStyle = '#93c5fd'; cx.lineWidth = 1.5 * lw; ring(u.x, u.y, 8); cx.stroke(); }
        if (u.shieldHp > 0) { const a0 = Math.atan2(u.fy, u.fx); cx.strokeStyle = '#7dd3fc'; cx.lineWidth = (1 + 2 * (u.shieldHp / u.shieldMax)) * lw; cx.beginPath(); cx.arc(u.x, u.y, 7.5, a0 - 0.9, a0 + 0.9); cx.stroke(); }
        if (G.t - u.lockT < 0.45 && u.locked.length) { cx.strokeStyle = '#a5f3fc'; cx.lineWidth = 0.6 * lw; for (const t of u.locked) { if (!alive(t)) continue; cx.beginPath(); cx.moveTo(u.x, u.y); cx.lineTo(t.x, t.y); cx.stroke(); cx.beginPath(); cx.moveTo(t.x, t.y - 5); cx.lineTo(t.x + 4, t.y); cx.lineTo(t.x, t.y + 5); cx.lineTo(t.x - 4, t.y); cx.closePath(); cx.stroke(); } }
        if (u.finT > 0) { cx.strokeStyle = '#f0abfc'; cx.lineWidth = (1 + 2 * (u.shieldHp / Math.max(1, u.shieldMax))) * lw; ring(u.x, u.y, 8.5); cx.stroke(); }
        for (const p of u.pods) { // remote pods: round the suit, or out at the side and back of their targets
          if (p.gone) continue; const w = WEAPONS[p.w], col = w?.col ?? '#a5f3fc';
          if (p.w === 'wire') { cx.strokeStyle = col; cx.lineWidth = 0.5 * lw; cx.beginPath(); cx.moveTo(u.x, u.y); cx.lineTo(p.x, p.y); cx.stroke(); }
          const s = (p.w === 'sword' || p.w === 'fin' ? 3.6 : 2.8) * Math.max(1, lw * 1.2);
          if (BLADE_POD.has(p.w) && p.t) { // a blade in flight: a thin sliver along its heading, with a short streak behind
            const a = p.dir ?? 0, ca = Math.cos(a), sa = Math.sin(a), L = s * 1.6, W = s * 0.45;
            cx.strokeStyle = col; cx.globalAlpha = 0.45; cx.lineWidth = 0.8 * lw; cx.beginPath(); cx.moveTo(p.x - ca * L * 2.6, p.y - sa * L * 2.6); cx.lineTo(p.x, p.y); cx.stroke(); cx.globalAlpha = 1;
            cx.fillStyle = col; cx.beginPath(); cx.moveTo(p.x + ca * L, p.y + sa * L); cx.lineTo(p.x - sa * W, p.y + ca * W); cx.lineTo(p.x - ca * L * 0.7, p.y - sa * L * 0.7); cx.lineTo(p.x + sa * W, p.y - ca * W); cx.closePath(); cx.fill();
            continue;
          }
          cx.fillStyle = col; cx.beginPath(); cx.moveTo(p.x, p.y - s); cx.lineTo(p.x + s * 0.6, p.y); cx.lineTo(p.x, p.y + s); cx.lineTo(p.x - s * 0.6, p.y); cx.closePath(); cx.fill();
        }
        if (u.satT > 0) { const k = 1 - u.satT / SAT.charge, dx = Math.cos(u.satAng), dy = Math.sin(u.satAng); cx.strokeStyle = `rgba(224,242,254,${0.2 + 0.6 * k})`; cx.lineWidth = (SAT.width * 0.15 + SAT.width * 0.35 * k); cx.setLineDash([6 * lw, 6 * lw]); cx.beginPath(); cx.moveTo(u.x, u.y); cx.lineTo(u.x + dx * SAT.range, u.y + dy * SAT.range); cx.stroke(); cx.setLineDash([]); }
        if (u.guard && u.side === 0) { cx.strokeStyle = '#7dd3fc'; cx.lineWidth = lw; cx.setLineDash([3 * lw, 3 * lw]); cx.beginPath(); cx.moveTo(u.x, u.y); cx.lineTo(u.guard.x, u.guard.y); cx.stroke(); cx.setLineDash([]); ring(u.guard.x, u.guard.y, u.guard.type === 'sq' ? 22 : 13); cx.stroke(); }
        const [lin, gen] = u.kind.split('-'), first = u.name.split(' ')[0];
        const sp = sprite(`ace-${first}`, `hero-${lin}-${gen}${fac}`, `hero-${lin}-${gen}`, `hero-${lin}${fac}`, `hero-${lin}`, 'hero');
        const o = show.off.get(u.id), ok = o && o.t > tick, k0 = ok ? (o!.t - tick) / 350 : 0; let vx = u.x + (ok ? o!.dx * k0 : 0), vy = u.y + (ok ? o!.dy * k0 : 0);
        if (G.arena) for (const e of G.U) { if (e === u || e.type !== 'hero' || e.dead || e.gone) continue; const dx = u.x - e.x, dy = u.y - e.y, d = Math.hypot(dx, dy); if (d < 16) { const k = (16 - d) / 2, nx = d > 0.1 ? dx / d : (u.side ? 1 : -1), ny = d > 0.1 ? dy / d : 0; vx += nx * k; vy += ny * k; } } // two suits locked in melee are drawn a step apart, so you can tell them apart
        const od = u.odT > 0, RED = '#ef4444';
        if (od) { // overdrive: the suit burns red, with a pulsing glow and red afterimages along its path
          const t0 = odTrail.get(u.id) ?? [], l0 = t0[t0.length - 1]; if (!l0 || Math.hypot(l0.x - vx, l0.y - vy) > 3) { t0.push({ x: vx, y: vy, fx: u.fx, fy: u.fy }); if (t0.length > 7) t0.shift(); } odTrail.set(u.id, t0);
          for (let i = 0; i < t0.length - 1; i++) { cx.globalAlpha = 0.12 + 0.3 * (i / t0.length); suit(t0[i].x, t0[i].y, t0[i].fx, t0[i].fy, G.arena ? 6.5 : 5.5, RED, RED); }
          const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 90 + u.id), R0 = (G.arena ? 20 : 16) * (0.9 + 0.2 * pulse), g = cx.createRadialGradient(vx, vy, 2, vx, vy, R0);
          g.addColorStop(0, 'rgba(239,68,68,0.55)'); g.addColorStop(1, 'rgba(239,68,68,0)'); cx.globalAlpha = 1; cx.fillStyle = g; cx.beginPath(); cx.arc(vx, vy, R0, 0, Math.PI * 2); cx.fill();
        } else if (odTrail.has(u.id)) odTrail.delete(u.id);
        cx.globalAlpha = 1;
        if (sp) { // the suit in its side's colour (a legend in its own); never smaller than 30 px, so the frame and where it faces can be read
          const ar = sp.naturalWidth / sp.naturalHeight, len = Math.max(SPRITE_LEN.hero, 30 / cam.z) * Math.sqrt(ar / 1.35);
          cx.shadowColor = od ? RED : u.leg ? u.leg.col : C.col; cx.shadowBlur = 5 * DPR;
          drawSprite(cx, tinted(sp, od ? RED : u.leg ? u.leg.col : C.col, len * cam.z * DPR), vx, vy, u.fx, u.fy, len); cx.shadowBlur = 0; cx.shadowColor = 'transparent';
        }
        else suit(vx, vy, u.fx, u.fy, G.arena ? 6.5 : 5.5, od ? RED : u.col || '#fff', od ? '#fca5a5' : C.col);
        bar(u.x, u.y, 26, u.hp / u.max, '#4ade80', -20); bar(u.x, u.y, 26, u.maxF ? u.focus / u.maxF : 0, '#22d3ee', -16); if (u.inf > 0) bar(u.x, u.y, 26, u.inf / 100, '#c084fc', -12);
        lab(u.x, u.y, u.name.split(' ')[0] + (u.state === 'returning' ? ' ↩' : u.chase ? ' ⚔' : u.hot ? ' HOT' : ''), '#fde68a', -23);
        if (G.arena) { const hw = u.inHand.map(x => x.w.n).join(' + '); lab(u.x, u.y, [HUMAN.names[u.human], u.handT > 0 ? 'Drawing' : hw].filter(Boolean).join(' · '), u.human >= 3 ? '#e9d5ff' : '#cbd5e1', 16, 0.85); }
        if ((G.arena || sel.has(u)) && u.target && alive(u.target) && u.state === 'idle') { // what it is doing: a dashed line to its target, cyan for the gun, orange for the blade
          const t = u.target, m = u.hand === 'm'; cx.strokeStyle = m ? 'rgba(251,146,60,.75)' : 'rgba(103,232,249,.55)'; cx.lineWidth = lw; cx.setLineDash(m ? [2 * lw, 2 * lw] : [5 * lw, 4 * lw]); cx.beginPath(); cx.moveTo(u.x, u.y); cx.lineTo(t.x, t.y); cx.stroke(); cx.setLineDash([]);
          if (m && t.type === 'hero' && t.hand === 'm' && Math.hypot(t.x - u.x, t.y - u.y) < 20 && u.id < t.id) { const mx = (u.x + t.x) / 2, my = (u.y + t.y) / 2, k = 4 + 2 * Math.sin(tick / 60); cx.strokeStyle = '#fde68a'; cx.lineWidth = 2 * lw; cx.beginPath(); cx.moveTo(mx - k, my - k); cx.lineTo(mx + k, my + k); cx.moveTo(mx - k, my + k); cx.lineTo(mx + k, my - k); cx.stroke(); if (G.arena) lab(mx, my, 'Blade lock', '#fde68a', -12, 0.9); } }
      }
    }
    const calls: typeof G.FX = [];
    for (const f of G.FX) {
      const a = clamp(f.ttl / f.max, 0, 1); cx.globalAlpha = a;
      if (f.k === 'shot' || f.k === 'trail') { cx.strokeStyle = f.col; cx.lineWidth = (f.k === 'trail' ? (G.arena ? 5 : 3) : G.arena ? 2 : 1.2) * lw; cx.beginPath(); cx.moveTo(f.x, f.y); cx.lineTo(f.x2, f.y2); cx.stroke(); }
      else if (f.k === 'slash') { cx.strokeStyle = f.col; cx.lineWidth = (G.arena ? 3 : 2) * lw; cx.beginPath(); const r0 = G.arena ? 11 : 6, g0 = (f.x * 7) % 6.28; cx.arc(f.x2, f.y2, r0, g0, g0 + (G.arena ? 2.4 : 3)); cx.stroke(); }
      else if (f.k === 'boom') { cx.fillStyle = 'rgba(251,146,60,.6)'; ring(f.x, f.y, f.r * (1.3 - a * 0.6)); cx.fill(); }
      else if (f.k === 'mark') { cx.strokeStyle = f.col; cx.lineWidth = 2 * lw; ring(f.x, f.y, 4 + 12 * (1 - a)); cx.stroke(); }
      else if (f.k === 'txt') lab(f.x, f.y, f.s, f.col, -14 - (1 - a) * 12, a);
      else if (f.k === 'ring') { cx.strokeStyle = f.col; cx.lineWidth = 3 * lw; ring(f.x, f.y, Math.max(2, f.r * (1 - a * 0.85))); cx.stroke(); cx.globalAlpha = a * 0.15; cx.fillStyle = f.col; cx.fill(); }
      else if (f.k === 'call') { if (loud(f.r)) calls.push(f); }
      else if (f.k === 'quantum') { // fades out where it was, fades in where it is now
        cx.globalAlpha = a * 0.7; suit(f.x, f.y, 1, 0, G.arena ? 6.5 : 5.5, 'rgba(134,239,172,.25)', f.col); cx.fillStyle = f.col;
        for (let i = 0; i < 8; i++) { const g = i * 0.785 + f.x, r = 4 + 14 * (1 - a); cx.fillRect(f.x + Math.cos(g) * r - lw, f.y + Math.sin(g) * r - lw, 2 * lw, 2 * lw); }
        cx.globalAlpha = 1 - a; cx.strokeStyle = f.col; cx.lineWidth = 1.5 * lw; ring(f.x2, f.y2, 4 + 10 * a); cx.stroke(); cx.globalAlpha = a;
        if (f.s && G.arena) lab(f.x2, f.y2, f.s, f.col, -30 - (1 - a) * 8, a);
      }
      else if (f.k === 'dodge' || f.k === 'block') { // getting out of the way, or taking it on the shield: shown where it happened
        const dx = f.x - f.x2, dy = f.y - f.y2, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
        if (f.k === 'dodge') { cx.strokeStyle = f.col; cx.lineWidth = 1.2 * lw; cx.setLineDash([3 * lw, 3 * lw]); cx.beginPath(); cx.moveTo(f.x - ux * 14, f.y - uy * 14); cx.lineTo(f.x + ux * 26, f.y + uy * 26); cx.stroke(); cx.setLineDash([]); // the shot going past
          cx.globalAlpha = a * 0.45; suit(f.x, f.y, -ux, -uy, G.arena ? 6.5 : 5.5, 'rgba(255,255,255,.15)', '#e2e8f0'); cx.globalAlpha = a; // where the suit was
          const u = G.byId.get(f.r); if (u && u.human >= 3) { cx.strokeStyle = '#e9d5ff'; cx.lineWidth = lw; ring(u.x, u.y, 4 + 10 * (1 - a)); cx.stroke(); } }
        else { const g = Math.atan2(-uy, -ux); cx.strokeStyle = '#7dd3fc'; cx.lineWidth = 3 * lw; cx.beginPath(); cx.arc(f.x, f.y, 9, g - 0.8, g + 0.8); cx.stroke(); }
        if (f.s) lab(f.x, f.y, f.s, f.k === 'block' ? '#7dd3fc' : '#e2e8f0', -30 - (1 - a) * 8, a);
      }
      else if (f.k === 'spark') { cx.strokeStyle = f.col; cx.lineWidth = 1.6 * lw; const r = f.r * (1.4 - a * 0.6); cx.beginPath(); for (let i = 0; i < 6; i++) { const g = (i * Math.PI) / 3 + f.x; cx.moveTo(f.x + Math.cos(g) * r * 0.35, f.y + Math.sin(g) * r * 0.35); cx.lineTo(f.x + Math.cos(g) * r, f.y + Math.sin(g) * r); } cx.stroke(); }
      else if (f.k === 'num') lab(f.x, f.y, f.s, f.col, -18 - (1 - a) * 22, a);
    }
    cx.globalAlpha = 1; cx.shadowBlur = 0;
    if (gest && gest.k === 'order' && gest.drag && sl.length) {
      const P = linePlan(sl, toW(gest.sx, gest.sy), toW(gest.x, gest.y), { x: W, y: H / 2 });
      updM(); cx.setTransform(M.a * DPR, M.b * DPR, M.c * DPR, M.d * DPR, M.e * DPR, M.f * DPR);
      cx.strokeStyle = '#facc15'; cx.lineWidth = 2 * lw; cx.beginPath(); cx.moveTo(P.pts[0].x, P.pts[0].y); cx.lineTo(P.pts[P.pts.length - 1].x, P.pts[P.pts.length - 1].y); cx.stroke();
      for (const p of P.pts) { cx.fillStyle = 'rgba(250,204,21,.5)'; ring(p.x, p.y, 5); cx.fill(); cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x + P.nx * 12, p.y + P.ny * 12); cx.stroke(); }
    }
    const fs = innerWidth <= 700 ? 12 : 11; cx.setTransform(DPR, 0, 0, DPR, 0, 0);
    cx.save(); calls.slice(-2).forEach((f, i) => { // a legend's signature move, called out across the top of the field
      const a = clamp(f.ttl / f.max, 0, 1), big = innerWidth <= 700 ? 20 : 28, y = (innerWidth <= 700 ? 92 : 104) + i * (big * 1.62 + 22);
      cx.globalAlpha = Math.min(1, a * 1.6); cx.font = `800 ${big}px "Chakra Petch","Atkinson Hyperlegible",Verdana,sans-serif`; cx.textAlign = 'center';
      const txt = tr(f.s).toUpperCase(), wd = cx.measureText(txt).width + 40, x = cv.clientWidth / 2;
      cx.fillStyle = 'rgba(2,6,23,.72)'; cx.fillRect(x - wd / 2, y - big, wd, big * 1.62 + 12); cx.fillStyle = f.col; cx.fillRect(x - wd / 2, y + big * 0.62 + 12, wd * a, 2);
      cx.fillText(txt, x, y); const who = G.byId.get(f.r); if (who) { cx.font = `700 ${Math.round(big * 0.45)}px "Chakra Petch","Atkinson Hyperlegible",Verdana,sans-serif`; cx.fillStyle = '#e2e8f0'; cx.fillText(who.name, x, y + big * 0.62 + 6); } cx.globalAlpha = 1;
    }); cx.restore();
    if (show.flash && performance.now() < show.flashTo) { cx.save(); cx.globalAlpha = ((show.flashTo - performance.now()) / 260) * 0.22; cx.fillStyle = show.flash; cx.fillRect(0, 0, VW, VH); cx.restore(); } cx.font = `700 ${fs}px "Chakra Petch","Atkinson Hyperlegible",Verdana,sans-serif`; cx.textAlign = 'center';
    const put: [number, number, number, number][] = [], hits = (x: number, y: number, w: number, h: number) => put.some(r => x < r[0] + r[2] && r[0] < x + w && y < r[1] + r[3] && r[1] < y + h);
    for (const l of LB) {
      const p = toS(l.x, l.y);
      if (l.w) { cx.fillStyle = 'rgba(0,0,0,.7)'; cx.fillRect(p.x - l.w / 2, p.y + l.dy, l.w, 3); cx.fillStyle = l.col; cx.fillRect(p.x - l.w / 2, p.y + l.dy, l.w * clamp(l.f!, 0, 1), 3); continue; }
      let y = p.y + l.dy;
      if (l.a === undefined) { // a unit's name: when it would print over another name, lift it a line, or leave it out (the bars and the card still say who it is)
        const w = cx.measureText(l.s!).width + 4; let k = 0; while (k < 2 && hits(p.x - w / 2, y - fs, w, fs + 2)) { y -= fs + 2; k++; }
        if (hits(p.x - w / 2, y - fs, w, fs + 2)) continue; put.push([p.x - w / 2, y - fs, w, fs + 2]);
      }
      cx.globalAlpha = l.a ?? 1; cx.fillStyle = l.col; cx.fillText(l.s!, p.x, y); cx.globalAlpha = 1;
    }
    if (gest && gest.k === 'box') { cx.strokeStyle = '#facc15'; cx.lineWidth = 1; cx.setLineDash([5, 4]); cx.strokeRect(gest.sx, gest.sy, gest.x - gest.sx, gest.y - gest.sy); cx.setLineDash([]); }
    if (paused && G.phase === 'fight' && !G.over) { cx.fillStyle = 'rgba(250,204,21,.9)'; cx.font = '700 18px "Chakra Petch","Atkinson Hyperlegible",Verdana,sans-serif'; cx.fillText(tr('PAUSED'), VW / 2, q('.top').offsetHeight + 30); }
  }

  /* ----- picking and orders ----- */
  function unitAt(w: { x: number; y: number }, rad: number): Unit | null {
    let best: Unit | null = null, bd = 1e9;
    for (const u of G.U) {
      if (!targetable(u) || (u.side !== 0 && (!u.vis[0] || G.phase === 'deploy'))) continue;
      let d = d2(w, u);
      if (u.type === 'ship') d = Math.abs(w.x - u.x) < 38 && Math.abs(w.y - u.y) < 16 ? 20 : 1e9;
      else if (u.type === 'sq') { for (const s of u.suits) if (!s.dead) d = Math.min(d, d2(w, s)); if (d > 8 + rad) d = 1e9; }
      else if (d > 9 + rad) d = 1e9; else d -= 10;
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }
  const inZone = (x: number) => clamp(x, RULES.deploy[0] + 8, RULES.deploy[1] - 8);
  function place(l: Unit[], pts: { u: Unit; x: number; y: number }[]) { for (const p of pts) { p.u.x = p.u.tx = p.u.ax = inZone(p.x); p.u.y = p.u.ty = p.u.ay = clamp(p.y, 20, H - 20); for (const s of p.u.suits) { s.x = p.u.x; s.y = p.u.y; } } void l; }
  const take = (L: Unit[]) => { if (G.phase === 'fight') for (const u of L) u.ai = false; }; // giving an order takes the card off the AI
  function doMove(w: { x: number; y: number }) {
    const sh = [...sel].find(u => u.type === 'ship'); if (sh && G.phase === 'fight') { moveShip(G, sh, w.x, w.y); return; }
    const L = selList(); if (!L.length) return; take(L);
    if (G.phase === 'deploy') { let cx0 = 0, cy0 = 0; for (const u of L) { cx0 += u.x; cy0 += u.y; } cx0 /= L.length; cy0 /= L.length; place(L, L.map(u => ({ u, x: w.x + clamp(u.x - cx0, -70, 70), y: w.y + (u.y - cy0) }))); }
    else orderMove(G, L, w.x, w.y);
  }
  function doLine(a: { x: number; y: number }, b: { x: number; y: number }) {
    const L = selList(); if (!L.length) return; take(L);
    if (G.phase === 'deploy') place(L, linePlan(L, a, b, { x: W, y: H / 2 }).pts); else orderLine(G, L, a, b);
  }
  function doReturn(emergency: boolean) { let n = 0; for (const u of selList()) if (u.type === 'hero' && G.phase === 'fight') { beginReturn(G, u, emergency); n++; } return n; }

  /* ----- pointer input: mouse and touch ----- */
  let lp = 0; const P = new Map<number, { x: number; y: number }>();
  cv.addEventListener('contextmenu', e => e.preventDefault(), sig);
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    if (P.size === 2) { clearTimeout(lp); const [a, b] = [...P.values()]; gest = { k: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), a0: Math.atan2(b.y - a.y, b.x - a.x), z0: cam.z, r0: cam.rot, m0: toW((a.x + b.x) / 2, (a.y + b.y) / 2) }; return; }
    if (P.size > 2) return;
    const base = { sx: e.offsetX, sy: e.offsetY, x: e.offsetX, y: e.offsetY, touch: e.pointerType !== 'mouse', add: e.shiftKey || e.ctrlKey || e.metaKey, cam0: { cx: cam.cx, cy: cam.cy }, w0: toW(e.offsetX, e.offsetY), drag: false };
    if (!base.touch) gest = { ...base, k: e.button === 0 ? 'lclick' : e.button === 2 ? 'order' : 'pan' };
    else { gest = { ...base, k: boxMode ? 'box' : 'tap' }; if (!boxMode) lp = window.setTimeout(() => { if (gest && gest.k === 'tap' && selList().length) { gest.k = 'order'; try { navigator.vibrate?.(15); } catch { /* no vibration */ } } }, 400); }
  }, sig);
  cv.addEventListener('pointermove', e => {
    const p = P.get(e.pointerId); if (!p) return; p.x = e.offsetX; p.y = e.offsetY; if (!gest) return;
    if (gest.k === 'pinch') { touched(); if (P.size < 2) return; const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y); cam.z = clamp((gest.z0 * d) / gest.d0, fitZ * 0.6, fitZ * 6); cam.rot = gest.r0 + (Math.atan2(b.y - a.y, b.x - a.x) - gest.a0); shiftTo(gest.m0, (a.x + b.x) / 2, (a.y + b.y) / 2); return; }
    gest.x = e.offsetX; gest.y = e.offsetY;
    const moved = Math.hypot(gest.x - gest.sx, gest.y - gest.sy) > 9;
    if (gest.k === 'lclick' && moved) gest.k = 'box';
    if (gest.k === 'tap' && moved) { clearTimeout(lp); gest.k = 'pan'; }
    if (gest.k === 'order' && moved) gest.drag = true;
    if (gest.k === 'pan') { touched(); cam.cx = gest.cam0.cx; cam.cy = gest.cam0.cy; shiftTo(gest.w0, gest.x, gest.y); }
  }, sig);
  const up = (e: PointerEvent) => {
    P.delete(e.pointerId); clearTimeout(lp); if (!gest) return;
    if (gest.k === 'pinch') { if (P.size === 0) gest = null; return; }
    const g = gest; gest = null; const w = toW(g.x, g.y), rad = g.touch ? 10 / cam.z : 3 / cam.z, u = unitAt(w, rad);
    const canGuard = (w: Unit | null): w is Unit => !!w && w.side === 0 && w.type !== 'ship' && G.phase === 'fight' && selList().some(s => s.shieldMax > 0 && s !== w);
    if (guardPick && (g.k === 'lclick' || g.k === 'tap')) { if (canGuard(u)) { take(selList()); orderGuard(G, selList(), u); } guardPick = false; }
    else if (g.k === 'lclick') { if (u && u.side === 0 && u.type === 'ship' && G.phase === 'fight') { sel.clear(); sel.add(u); } else if (u && u.side === 0 && u.type !== 'ship') { if (g.add) sel.has(u) ? sel.delete(u) : sel.add(u); else { sel.clear(); sel.add(u); } } else if (!u && !g.add) sel.clear(); }
    else if (g.k === 'box') {
      const x0 = Math.min(g.sx, g.x), x1 = Math.max(g.sx, g.x), y0 = Math.min(g.sy, g.y), y1 = Math.max(g.sy, g.y); if (!g.add) sel.clear(); updM();
      for (const m of mineAll()) { if (!active(m)) continue; const p = toS(m.x, m.y); if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) sel.add(m); }
      if (boxMode) boxMode = false;
    } else if (g.k === 'order') { if (g.drag) doLine(toW(g.sx, g.sy), w); else if (u && u.side !== 0 && G.phase === 'fight') (take(selList()), orderAttack(G, selList(), u)); else if (canGuard(u) && !sel.has(u)) (take(selList()), orderGuard(G, selList(), u)); else doMove(w); }
    else if (g.k === 'tap') {
      if (u && u.side === 0 && (u.type !== 'ship' || G.phase === 'fight')) { if (sel.size === 1 && sel.has(u)) sel.clear(); else { sel.clear(); sel.add(u); } }
      else if (u && u.side !== 0 && selList().length && G.phase === 'fight') (take(selList()), orderAttack(G, selList(), u)); else if (selList().length) doMove(w);
    }
    sync();
  };
  cv.addEventListener('pointerup', up, sig); cv.addEventListener('pointercancel', up, sig);
  cv.addEventListener('wheel', e => { e.preventDefault(); touched(); const b = toW(e.offsetX, e.offsetY); cam.z = clamp(cam.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12), fitZ * 0.6, fitZ * 6); shiftTo(b, e.offsetX, e.offsetY); }, { passive: false, signal: ac.signal });
  window.addEventListener('keydown', e => {
    const t = e.target as HTMLElement; if (t.tagName === 'SELECT' || t.tagName === 'INPUT' || (t.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter'))) return;
    const k = e.key.toLowerCase(); keys.add(k);
    if (e.key === ' ') { e.preventDefault(); togglePause(); } else if (k === 'r') doReturn(false); else if (k === 'f') { for (const u of selList()) if (u.type === 'hero') useAbility(G, u); } else if (k === 'c') { const s = ship(G, 0); if (s) chargeBeam(G, s); } else if (k === 'g') { for (const u of selList()) if (u.type === 'hero') useLimiter(G, u); } else if (k === 'h') { for (const u of selList()) if (u.type === 'hero') useOverdrive(G, u); } else if (k === 'j') { for (const u of selList()) if (u.type === 'hero') useResonance(G, u); } else if (k === 'v') { for (const u of selList()) if (u.type === 'hero') { if (u.wide === 'map') useMap(G, u); else if (u.wide === 'sat') useSat(G, u); } } else if (k === 'k') { for (const u of selList()) if (u.type === 'hero') useSweep(G, u); }
    else if (k === 't') cam.tilt = cam.tilt === 1 ? 0.6 : 1; else if (e.key === 'Escape') sel.clear();
    else if (/^[1-9]$/.test(e.key)) { if (e.ctrlKey || e.metaKey) { e.preventDefault(); groups[e.key] = [...sel]; } else if (groups[e.key]) { sel.clear(); for (const u of groups[e.key]) if (active(u)) sel.add(u); } }
    sync();
  }, sig);
  window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()), sig);
  window.addEventListener('resize', resize, sig);
  function panKeys(dt: number) {
    if (keys.has('q')) cam.rot -= 1.4 * dt; if (keys.has('e')) cam.rot += 1.4 * dt;
    let dx = 0, dy = 0; if (keys.has('a') || keys.has('arrowleft')) dx--; if (keys.has('d') || keys.has('arrowright')) dx++; if (keys.has('w') || keys.has('arrowup')) dy--; if (keys.has('s') || keys.has('arrowdown')) dy++;
    if (dx || dy) { touched(); const s = 420 * dt, a = toW(VW / 2, SY), b = toW(VW / 2 + dx * s, SY + dy * s); cam.cx += b.x - a.x; cam.cy += b.y - a.y; }
  }

  /* ----- HUD ----- */
  const togglePause = () => { if (G.phase === 'fight' && !G.over) { paused = !paused; sync(); } };
  function sync() {
    q('[data-b=pause]').textContent = paused ? 'Resume' : 'Pause'; q('[data-b=speed]').textContent = `${speed}×`;
    const mine = mineAll(), n = mine.filter(u => u.ai).length;
    q('[data-b=aiall]').textContent = `AI: ${n === 0 ? 'none' : n === mine.length ? 'all' : 'mixed'}`;
    q('[data-b=box]').classList.toggle('on', boxMode); q('[data-b=tilt]').classList.toggle('on', cam.tilt !== 1);
    q<HTMLSelectElement>('[data-b=stance]').value = G.stance[0];
    q('.deploy').classList.toggle('hidden', G.phase !== 'deploy');
    hud();
  }
  function buildCards() {
    q('.cards').innerHTML = mineAll().map(u => `<div class="${u.type === 'hero' ? 'card ace' : 'card'}" data-id="${u.id}"><b>${u.type === 'hero' ? '★ ' + esc(u.name.split(' ')[0]) : (u.elite ? '★' : '') + u.kind + ' · ' + esc(u.name)}</b><span></span><div class="bar"><i style="background:#4ade80"></i></div><div class="bar"><i style="background:${u.type === 'hero' ? '#22d3ee' : '#facc15'}"></i></div></div>`).join(''); floorText(q('.cards'));
  }
  let lastTap = { id: 0, t: 0 };
  q('.cards').addEventListener('pointerup', e => {
    const el = (e.target as HTMLElement).closest('.card') as HTMLElement | null; if (!el) return;
    const u = G.byId.get(+el.dataset.id!); if (!u || !alive(u) || u.routing) return;
    const now = performance.now(); if (lastTap.id === u.id && now - lastTap.t < 350 && u.state !== 'docked') { cam.cx = u.x; cam.cy = u.y; } lastTap = { id: u.id, t: now };
    if (e.pointerType === 'mouse' && !(e.shiftKey || e.ctrlKey || e.metaKey)) { sel.clear(); sel.add(u); } else sel.has(u) ? sel.delete(u) : sel.add(u);
    sync();
  }, sig);
  function hud() {
    for (const u of [...sel]) if (!alive(u) || u.routing) sel.delete(u);
    for (const el of q('.cards').children as unknown as HTMLElement[]) {
      const u = G.byId.get(+el.dataset.id!); if (!u) continue; const gone = !alive(u);
      el.classList.toggle('sel', sel.has(u)); el.classList.toggle('dead', gone); el.classList.toggle('rout', u.routing); el.classList.toggle('auto', u.ai);
      const [a, b] = el.querySelectorAll<HTMLElement>('.bar i'), sp = el.querySelector('span')!;
      if (u.type === 'hero') { a.style.width = (u.hp / u.max) * 100 + '%'; b.style.width = (u.maxF ? u.focus / u.maxF : 0) * 100 + '%'; sp.textContent = u.dead ? (u.crashed ? 'Crashed' : 'Shot down') : u.state === 'docked' ? (u.held ? 'In ship' : `Resting ${Math.ceil(u.dockT)} s`) : u.state === 'returning' ? 'Returning' : u.chase ? 'Chasing' : u.ai ? 'AI' : 'Your orders'; }
      else { a.style.width = (nAlive(u) / 5) * 100 + '%'; b.style.width = u.morale + '%'; sp.textContent = gone ? (u.gone ? 'Fled' : 'Destroyed') : u.routing ? 'Routing' : u.ai ? 'AI' : 'Your orders'; }
    }
    const s0 = ship(G, 0), s1 = ship(G, 1), spct = (s: Unit | undefined) => (s ? Math.max(0, Math.min(100, Math.ceil((s.hp / s.max) * 100))) : 0);
    const aces = (sd: number) => { const l = G.U.filter(u => u.side === sd && u.type === 'hero'); return l.length ? Math.max(0, Math.min(100, Math.ceil((100 * l.reduce((n, u) => n + (u.dead || u.gone ? 0 : Math.max(0, u.hp) / u.max), 0)) / l.length))) : 0; };
    let extra = '';
    if (G.cps.length) extra = ` · Objective ${Math.floor(G.score[0])} – ${Math.floor(G.score[1])} (first to ${RULES.capTarget})`;
    else if (G.type === 'hold') extra = ` · Hold for ${fmt(Math.max(0, G.holdT - G.t))}`;
    else if (G.type === 'scrap') extra = ` · Salvage banked ${G.banked.length} · piles left ${G.piles.filter(p => !p.taken).length} · ${fmt(Math.max(0, G.limit - G.t))} left`;
    if (G.threeWay) extra = ` · ${objProgress(G).text}`;
    if (G.swarm) extra =` · Wave ${G.swarm.wave} · ${G.swarm.open ? `Core open ${Math.floor(G.swarm.prog)}/${SWARM.need} s` : `Core sealed ${G.swarm.downed}/${G.swarm.openAt}`} · ${fmt(Math.max(0, G.limit - G.t))} left`;
    if (G.arena) extra = ` · ${fmt(Math.max(0, G.limit - G.t))} left`;
    if (G.arena) q('.stat').innerHTML = `<span class="bt-sys">LIVE</span><span class="acc">ACES ${aces(0)}%</span><span class="ship-bar"><i style="width:${aces(0)}%;background:var(--acc)"></i></span><b>${fmt(G.t)}</b><span class="ship-bar"><i style="width:${aces(1)}%;background:var(--bad)"></i></span><span class="bad">LEGENDS ${aces(1)}%</span><span>${esc(extra.replace(/^ · /, ''))}</span>`;
    else q('.stat').innerHTML = `<span class="bt-sys">LIVE</span><span class="acc">SHIP ${spct(s0)}%</span><span class="ship-bar"><i style="width:${spct(s0)}%;background:var(--acc)"></i></span><b>${fmt(G.t)}</b>${G.type === 'scrap' || G.swarm ? '' : `<span class="ship-bar"><i style="width:${spct(s1)}%;background:var(--bad)"></i></span><span class="bad">FOE ${spct(s1)}%</span>`}${extra ? `<span>${esc(extra.replace(/^ · /, ''))}</span>` : ''}`;
    const L = [...sel].filter(alive); let h = '';
    if (L.length === 1 && L[0].type === 'ship') {
      const u = L[0], b = u.beam;
      h = `<b>${esc(u.name)}</b><br>Health ${Math.ceil(u.hp)}/${u.max} · Armour ${u.arm} · Speed ${u.speed} m/s · Hangar ${u.slots}<br>${u.moving ? 'Under way' : 'Holding position'}${u.ai ? ' · AI fires the cannon' : ''}
        <div class="row"><button data-b="beam" ${!b || u.bmCd > 0 || u.bmCharge ? 'disabled' : ''} title="${b ? `${b.dmg} to every suit in a line ${b.width} m wide and ${b.range} m long, aimed where it hits the most enemy suits. Warns your army to spread out of the line before firing. Key C.` : 'This mothership has no main cannon. Fit one in the Factory.'}">${!b ? 'No main cannon' : u.bmCharge ? `Charging ${u.bmCharge.t.toFixed(1)}s` : u.bmCd > 0 ? `Main cannon ${Math.ceil(u.bmCd)}s` : 'Main cannon'}</button><button data-b="shipai" class="${u.ai ? 'on' : ''}" title="With AI on, the ship fires its cannon by itself when the line is worth it">${u.ai ? 'AI fires' : 'You fire'}</button></div><p class="small dim">Right click (or tap) the ground to move the ship.</p>`;
    } else if (L.length === 1) {
      const u = L[0], ammo = u.wp.map(x => `${esc(x.w.n)}${isFinite(x.max) ? ` ${Math.ceil(x.ammo)}/${x.max}` : ''}`).join(' · ');
      if (u.type === 'hero') {
        const [lin, gs] = u.kind.split('-'), thumb = hangarArt(lin, Number((gs || 'g1').slice(1)) || 1);
        const hpP = Math.max(0, Math.min(100, (u.hp / u.max) * 100)), fP = u.maxF ? Math.max(0, Math.min(100, (u.focus / u.maxF) * 100)) : 0;
        h = `${thumb ? `<div class="bt-ace-head"><img src="${thumb}" alt=""><div><b>★ ${esc(u.name)}</b><div class="small acc up">${esc(LINEAGES[lin as Lineage]?.n ?? lin)} · Gen ${Number((gs || 'g1').slice(1)) || 1}</div></div></div>` : `<b>★ ${esc(u.name)}</b>`}<div class="small" data-tip="${esc(`${HUMAN.names[u.human]}\nWhen a shot misses: ${HUMAN.dodge[u.human]}\nThe pilot ${HUMAN.how[u.human]}.`)}" tabindex="0">${HUMAN.names[u.human]} · ${HUMAN.dodge[u.human]}</div><div class="small" data-tip="${esc(`${STYLE_NAME[u.style]}\nThis ace ${STYLES[u.style]}.`)}" tabindex="0">${STYLE_NAME[u.style]}</div>${u.intent !== 'any' ? `<div class="small">${u.intent === 'disable' ? 'Aims for arms, legs and camera' : 'Aims for the cockpit'}</div>` : ''}${u.broke.size ? `<div class="small bad"><span>Broken</span>: <span>${[...u.broke].map(k => PART_NAME[k]).join(', ')}</span></div>` : ''}${u.nl || u.aw ? `<div class="small acc">${[...(u.nl ? [`Neural link +${neural(u)}`] : []), ...(u.aw ? [`${u.awT > 0 ? `Awakened ${Math.ceil(u.awT)}s` : u.awUsed ? 'Awakening used' : `Awakening < ${Math.round(AWAKEN.hp * 100)}%`}`] : [])].join(' · ')}</div>` : ''}${u.inf > 0 ? `<div class="small bad"><b>Infection ${Math.floor(u.inf)}%</b></div>` : ''}<div class="bar-row"><span>HP</span><div class="track"><div class="fill" style="width:${hpP}%;background:var(--good)"></div></div><b>${Math.ceil(u.hp)}</b></div><div class="bar-row"><span>FOCUS</span><div class="track"><div class="fill" style="width:${fP}%"></div></div><b>${Math.floor(u.focus)}</b></div><div class="small dim pairs">${[`RE ${u.st.re}`, `SH ${u.st.sh}`, `ME ${u.st.me}`, `DEF ${u.st.re + u.mob + u.defMod - focusPen(u)}`, ...(u.shieldMax ? [`SHD ${Math.ceil(u.shieldHp)}`] : []), ...(u.wp.some(x => x.w.lock) ? [`LOCK ${locks(u)}`] : [])].map(s => `<span>${s}</span>`).join(' · ')}</div><div class="small">${ammo}</div><div class="row">`;
        if (u.state === 'docked') h += `<button data-b="launch">Launch</button>`;
        else if (G.phase === 'fight') {
          const s = ship(G, 0), shut = s ? heavyFire(G, s) || slotsFree(G, 0) <= 0 : true;
          h += `<button data-b="ret">${u.state === 'returning' ? 'Returning…' : 'Return to ship'}</button><button data-b="emer" title="Lands at once, even under fire. Risk of damage or a crash.">Emergency landing${shut ? ' (hatch shut!)' : ''}</button>`;
          if (u.shieldMax > 0) h += `<button data-b="guard" class="${u.guard || guardPick ? 'on' : ''}" title="Stand between an ally and the enemy and take the shots meant for it. Press, then pick the ally. Right-clicking an ally does the same.">${guardPick ? 'Pick the ally to guard…' : u.guard ? `Guarding ${esc(u.guard.name)} (stop)` : 'Guard an ally'}</button>`;
          if (u.lim) h += `<button data-b="lim" ${u.limCd > 0 || u.limX > 0 ? 'disabled' : ''} class="${u.limT > 0 ? 'on' : ''}" title="Gen 6: for ${LIMITER.t} s attack +${LIMITER.att}, defence +${LIMITER.def}, melee damage ×${LIMITER.melee}, faster, no heat. Then ${LIMITER.after} s spent: attack −${LIMITER.xAtt}, defence −${LIMITER.xDef}, slower. Key G.">${u.limT > 0 ? `Limiter released ${Math.ceil(u.limT)}s` : u.limX > 0 ? `Spent ${Math.ceil(u.limX)}s` : 'Limiter release'}${u.limCd > 0 && u.limT <= 0 && u.limX <= 0 ? ` ${Math.ceil(u.limCd)}s` : ''}</button>`;
          if (u.od) h += `<button data-b="od" ${u.odCd > 0 || u.odX > 0 ? 'disabled' : ''} class="${u.odT > 0 ? 'on' : ''}" title="Gen ${Math.min(10, u.gen)} overdrive: for ${odOf(u.gen).t} s ${Math.round((odOf(u.gen).speed - 1) * 100)}% faster, weapons fire ${odOf(u.gen).rof} times as fast, defence +${odOf(u.gen).def}${odOf(u.gen).locks ? `, ${odOf(u.gen).locks} more lock-on targets` : ''}, no heat. Then Focus drops and the suit is slower for ${odOf(u.gen).after} s. Every ${odOf(u.gen).cd} s. Key H.">${u.odT > 0 ? `Overdrive ${Math.ceil(u.odT)}s` : u.odX > 0 ? `Spent ${Math.ceil(u.odX)}s` : 'Overdrive'}${u.odCd > 0 && u.odT <= 0 && u.odX <= 0 ? ` ${Math.ceil(u.odCd)}s` : ''}</button>`;
          if (u.wide) { const map = u.wide === 'map', why = u.wideN <= 0 ? (map ? 'No shells left' : 'Already fired') : u.satT > 0 ? 'Charging' : u.wideCd > 0 ? `Ready in ${Math.ceil(u.wideCd)} s` : ''; h += `<button data-b="wide" ${why ? 'disabled' : ''} title="${map ? `MAP launcher: a shell over the thickest group of enemies within ${MAP.range} m, ${MAP.dmg} to everything within ${MAP.rad} m. Your own units there lose ${MAP.friend * 100}% of their health. ${u.wideN} left.` : `Satellite cannon, once a battle: the suit stands still for ${SAT.charge} s, then one beam ${SAT.width} m wide and ${SAT.range} m long. Your own units in it lose ${SAT.friend * 100}% of their health.`} Key V.${why ? ' ' + why + '.' : ''}">${map ? 'MAP launcher' : 'Satellite cannon'}${why ? ` · ${why}` : ''}</button>`; }
          if (u.swp) h += `<button data-b="swp" ${u.swpCd > 0 ? 'disabled' : ''} title="Gen 10: a beam ${SWEEP.width} m wide and ${SWEEP.range} m long, aimed where it crosses the most enemy suits. Everything of the enemy in it is destroyed; your own units in it lose ${Math.round(SWEEP.friend * 100)}% of their health. Key K.">${u.swpCd > 0 ? `Sweep beam ${Math.ceil(u.swpCd)}s` : 'Sweep beam'}</button>`;
          if (G.swarm && u.side === 0) h += `<button data-b="cut" ${u.inf < 10 ? 'disabled' : ''} title="Cut away the infected parts: infection −${INFECT.cut}, a quarter of the suit's health with it.${u.inf < 10 ? ' Not infected enough to need it.' : ''}">Cut away</button><button data-b="boom" class="warn" ${u.inf < INFECT.selfAt ? 'disabled' : ''} title="${u.inf < INFECT.selfAt ? `Possible once infection reaches ${INFECT.selfAt}%.` : `The pilot dies and takes every enemy within ${INFECT.blastR} m with them.`}">Self-destruct</button>`;
          if (u.rs) h += `<button data-b="rs" ${u.rsUsed ? 'disabled' : ''} class="${u.rsT > 0 ? 'on' : ''}" title="Gen 10, once a battle: for ${RESONANCE.t} s no ranged shot hits a friendly unit within ${RESONANCE.rad} m, and enemies there cannot fire. Key J.">${u.rsT > 0 ? `Resonance field ${Math.ceil(u.rsT)}s` : u.rsUsed ? 'Resonance field used' : 'Resonance field'}</button>`;
          if (u.ability) h += `<button data-b="abil" ${u.abCd > 0 ? 'disabled' : ''} class="${u.abOn || u.abT > 0 ? 'on' : ''}">${esc(Object.values(LINEAGES).find(l => l.ability === u.ability)?.abName ?? '')}${u.abCd > 0 ? ` ${Math.ceil(u.abCd)}s` : ''}</button>`;
        } else h += `<button data-b="hold">Wait inside the ship</button>`;
        h += `</div><div class="row"><label>Pursuit <select data-b="pursuit">${(['ask', 'judge', 'always', 'never'] as Pursuit[]).map(p => `<option value="${p}" ${u.pursuit === p ? 'selected' : ''}>${{ ask: 'Ask me', judge: 'AI decides', always: 'Always chase', never: 'Never chase' }[p]}</option>`).join('')}</select></label></div>`;
      } else {
        const sqP = (nAlive(u) / 5) * 100, mP = Math.max(0, Math.min(100, u.morale));
        h = `<b>${u.elite ? '★ ' : ''}${esc(u.name)} squad</b> <span class="small acc">${esc(u.role)}</span>${(() => { const al = u.suits.filter(q => !q.dead), a = al.filter(q => q.arm).length, hd = al.filter(q => q.head).length, lg = al.filter(q => q.legs).length; return a || hd || lg ? `<div class="small bad">${[a ? `${a} disarmed` : '', hd ? `${hd} camera out` : '', lg ? `${lg} legs out` : ''].filter(Boolean).join(' · ')}</div>` : ''; })()}${u.inf > 0 ? `<div class="small bad"><b>Infection ${Math.floor(u.inf)}%</b></div>` : ''}<div class="bar-row"><span>SUITS</span><div class="track"><div class="fill" style="width:${sqP}%;background:var(--good)"></div></div><b>${nAlive(u)}/5</b></div><div class="bar-row"><span>MORALE</span><div class="track"><div class="fill" style="width:${mP}%;background:var(--sel)"></div></div><b>${Math.round(u.morale)}</b></div><div class="small dim pairs">${[`SH ${u.st.sh}`, `ME ${u.st.me}`, `RE ${u.st.re}`, `ARM ${u.arm}`, ...(u.auraOn ? ['AURA'] : [])].map(s => `<span>${s}</span>`).join(' · ')}</div><div class="small">${ammo}</div>${u.load.length ? `<div class="small acc">Salvage ${u.load.length}/${u.cap}</div>` : ''}`;
      }
    } else if (L.length > 1) h = `<b>${L.length} units selected</b>`;
    if (G.swarm && L.length === 1 && L[0].type === 'sq' && L[0].side === 0 && G.phase === 'fight') { const u = L[0]; h += `<div class="row"><button data-b="boom" class="warn" ${u.inf < INFECT.selfAt ? 'disabled' : ''} title="${u.inf < INFECT.selfAt ? `Possible once infection reaches ${INFECT.selfAt}%.` : `The squad is lost and takes every enemy within ${INFECT.blastR} m with it.`}">Self-destruct</button></div>`; }
    if (L.length && G.phase === 'fight' && L.every(u => u.type !== 'ship')) h += `<div class="row"><button data-b="withdraw" title="Leave the battle by your map edge. The unit keeps its suits and earns half XP.">${L.every(u => u.withdraw) ? 'Withdrawing…' : 'Withdraw from battle'}</button></div>`;
    if (L.length && L.every(u => u.type !== 'ship')) h += `<div class="row"><button data-b="ai" class="${L.every(u => u.ai) ? 'on' : ''}">${L.every(u => u.ai) ? 'AI controls' : 'You control'}</button><button data-b="aggr" title="How long this unit stays in a losing fight. A Careful squad down to two suits pulls out when a shield suit under AI control can cover it.">${['Careful', 'Normal', 'Reckless'][L[0].aggr]}</button></div>`;
    const info = q('.info'); if (info.dataset.h !== h) { info.innerHTML = h; info.dataset.h = h; floorText(info); } q('.info-tab').hidden = !h;
    q('.log').innerHTML = G.msgs.filter(m => G.t - m.t < 9).slice(-5).map(m => `<div>${esc(m.s)}</div>`).join('');
    const p = G.prompts[0], pr = q('.prompt');
    pr.classList.toggle('hidden', !p);
    if (p && pr.dataset.id !== String(p.t)) {
      pr.dataset.id = String(p.t); promptAt = performance.now();
      pr.innerHTML = `<b>${esc(p.target.name)} is breaking off.</b> ${esc(p.hero.name)} can chase.<br>Target HP ${Math.round((p.target.hp / p.target.max) * 100)}% · Focus ${Math.round((p.target.focus / p.target.maxF) * 100)}%<br><i>Recommend: ${p.chase ? 'pursue' : 'let go'} — ${esc(p.reason)}</i><div class="row"><button data-b="p-pursue">Pursue</button><button data-b="p-let">Let go</button><button data-b="p-auto">Auto</button></div><label><input type="checkbox" data-b="p-always"> Always let the AI decide for this ace</label><div class="bar"><i style="background:#facc15;width:100%"></i></div>`;
    }
    if (p) (pr.querySelector('.bar i') as HTMLElement).style.width = Math.max(0, 100 - ((performance.now() - promptAt) / 5000) * 100) + '%';
  }
  let promptAt = 0;
  function answer(p: Prompt, c: 'pursue' | 'let' | 'auto') { if (q<HTMLInputElement>('[data-b=p-always]')?.checked) p.hero.pursuit = 'judge'; resolvePrompt(G, p, c); hud(); }
  function finish() {
    if (done) return; done = true;
    const e = q('.end'), won = G.over!.outcome === 'win'; e.classList.remove('hidden');
    e.querySelector('h1')!.textContent = won ? (G.type === 'scrap' ? 'Collection over' : 'Victory') : G.over!.outcome === 'lose' ? 'Defeat' : G.over!.outcome === 'retreat' ? 'Retreat' : 'Draw';
    e.querySelector('p')!.textContent = G.over!.why[0].toUpperCase() + G.over!.why.slice(1) + `. Battle time ${fmt(G.t)}.`;
  }
  root.addEventListener('click', e => {
    const el = (e.target as HTMLElement).closest('[data-b]') as HTMLElement | null; if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
    const b = el.dataset.b!, L = [...sel].filter(alive), one = L[0];
    if (b === 'infotab') { infoOpen = !infoOpen; try { localStorage.setItem('mechawar.info', infoOpen ? '1' : '0'); } catch { /* no storage */ } foldInfo(); return; }
    if (b === 'pause') togglePause(); else if (b === 'speed') speed = speed === 1 ? 2 : speed === 2 ? 4 : speed === 4 ? 0.5 : 1;
    else if (b === 'aiall') { const mine = mineAll(), on = !mine.every(u => u.ai); for (const u of mine) { u.ai = on; if (!on) { u.tx = u.x; u.ty = u.y; u.order = null; } } }
    else if (b === 'box') boxMode = !boxMode; else if (b === 'all') { const m = mineAll().filter(active); if (selList().length === m.length) sel.clear(); else { sel.clear(); m.forEach(u => sel.add(u)); } }
    else if (b === 'rl') rotBy(-Math.PI / 4); else if (b === 'rr') rotBy(Math.PI / 4); else if (b === 'tilt') cam.tilt = cam.tilt === 1 ? 0.6 : 1; else if (b === 'view') resetView();
    else if (b === 'help') { if (G.phase === 'fight') paused = true; q('.help').classList.remove('hidden'); } else if (b === 'closehelp') q('.help').classList.add('hidden');
    else if (b === 'start') { startFight(G); sel.clear(); }
    else if (b === 'retreat') { if (el.dataset.sure) { if (G.phase === 'deploy') startFight(G); retreat(G); } else { el.dataset.sure = '1'; el.textContent = 'Click again to confirm'; setTimeout(() => { delete el.dataset.sure; el.textContent = G.type === 'scrap' ? 'End collection' : 'Retreat'; }, 3000); } }
    else if (b === 'finish') { o.onEnd(result(G)); return; }
    else if (b === 'launch' && one) { if (G.phase === 'deploy') one.held = false, one.state = 'idle'; else launch(G, one); }
    else if (b === 'hold' && one) { one.held = true; one.state = 'docked'; }
    else if (b === 'withdraw') orderWithdraw(G, L);
    else if (b === 'ret') doReturn(false); else if (b === 'emer') doReturn(true); else if (b === 'abil' && one) useAbility(G, one); else if (b === 'lim' && one) useLimiter(G, one); else if (b === 'beam' && one) chargeBeam(G, one); else if (b === 'shipai' && one) one.ai = !one.ai; else if (b === 'od' && one) useOverdrive(G, one); else if (b === 'swp' && one) useSweep(G, one); else if (b === 'wide' && one) { if (one.wide === 'map') useMap(G, one); else useSat(G, one); } else if (b === 'cut' && one) cutAway(G, one); else if (b === 'boom' && one) selfDestruct(G, one); else if (b === 'rs' && one) useResonance(G, one);
    else if (b === 'ai') { const on = !L.every(u => u.ai); for (const u of L) { u.ai = on; if (!on) { u.tx = u.x; u.ty = u.y; u.order = null; u.target = null; } } }
    else if (b === 'aggr') { const v = (one.aggr + 1) % 3; for (const u of L) u.aggr = v; }
    else if (b === 'guard' && one) { if (one.guard) { orderGuard(G, [one], null); guardPick = false; } else guardPick = !guardPick; }
    else if (b.startsWith('p-') && G.prompts[0]) answer(G.prompts[0], b.slice(2) as 'pursue' | 'let' | 'auto');
    q('.info').dataset.h = ''; sync();
  }, sig);
  root.addEventListener('change', e => {
    const el = e.target as HTMLSelectElement, b = el.dataset.b;
    if (b === 'stance') G.stance[0] = el.value as Stance; else if (b === 'pursuit') for (const u of sel) if (u.type === 'hero') u.pursuit = el.value as Pursuit;
  }, sig);

  /** The arena's camera and effects, once a frame. */
  function arenaShow(now: number, el: number) {
    for (const f of G.FX) { if (show.seen.has(f)) continue; show.seen.add(f);
      if (f.k === 'call' && loud(f.r)) { show.slowTo = now + 900; show.shake = Math.max(show.shake, 0.35); show.flash = f.col; show.flashTo = now + 260; } }
    if (show.shake > 0) { show.shake -= el; const k = 7 * show.shake; show.shx = (Math.random() - 0.5) * k * 2; show.shy = (Math.random() - 0.5) * k * 2; } else show.shx = show.shy = 0;
    const hs = G.U.filter(u => u.type === 'hero' && !u.dead && !u.gone);
    for (const u of hs) { const t = show.trail.get(u.id) ?? []; const l = t[t.length - 1]; if (!l || Math.hypot(l.x - u.x, l.y - u.y) > 2) { t.push({ x: u.x, y: u.y }); if (t.length > 14) t.shift(); } show.trail.set(u.id, t); }
    if (!hs.length || now - show.userAt < 5000 || gest) return; // you moved the camera: it is yours for a while
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const u of hs) { x0 = Math.min(x0, u.x); x1 = Math.max(x1, u.x); y0 = Math.min(y0, u.y); y1 = Math.max(y1, u.y); }
    const top = q('.top').offsetHeight + 4, bot = q('.cards').offsetHeight + 4, ah = VH - top - bot, bw = x1 - x0 + 180, bh = y1 - y0 + 180;
    const z = clamp(port ? Math.min(ah / bw, VW / bh) : Math.min(VW / bw, ah / bh), fitZ, fitZ * 3.2), k = Math.min(1, el * 2.2);
    cam.z += (z - cam.z) * k; cam.cx += ((x0 + x1) / 2 - cam.cx) * k; cam.cy += ((y0 + y1) / 2 - cam.cy) * k;
  }
  /* ----- main loop ----- */
  let last = performance.now(), acc = 0, lastUI = 0;
  function frame(now: number) {
    if (dead) return;
    const el = Math.min(0.1, (now - last) / 1000); last = now; panKeys(el);
    if (G.phase === 'fight' && !paused && !G.over) {
      const p = G.prompts[0]; if (p && now - promptAt > 5000) answer(p, 'auto');
      acc += el * (G.prompts.length ? 0.12 : speed) * (now < show.slowTo ? 0.3 : 1); let n = 0; while (acc >= DT && n < 12) { step(G); acc -= DT; n++; } if (n === 12) acc = 0;
    }
    for (const f of G.FX) { if ((f.k !== 'dodge' && f.k !== 'block') || show.seen.has(f)) continue; show.seen.add(f);
      const u = G.byId.get(f.r); if (!u) continue;
      if (!G.arena || (show.said.get(u.id) ?? 0) > now) f.s = ''; else show.said.set(u.id, now + 700); // one word at a time per suit
      if (f.k === 'dodge') { const dx = f.x - f.x2, dy = f.y - f.y2, d = Math.hypot(dx, dy) || 1, side = (f.r + Math.floor(now / 500)) % 2 ? 1 : -1, amp = [6, 9, 8, 7, 3, 3][u.human] ?? 6; show.off.set(u.id, { dx: (-dy / d) * side * amp, dy: (dx / d) * side * amp, t: now + 350 }); } }
    if (G.arena) arenaShow(now, el);
    if (G.over) finish();
    draw();
    if (now - lastUI > 200) { lastUI = now; hud(); }
    requestAnimationFrame(frame);
  }
  resize(); buildCards();
  const firstUnit = mineAll().find(u => u.type === 'hero') ?? mineAll()[0];
  if (firstUnit) sel.add(firstUnit);
  resetView(); sync(); requestAnimationFrame(frame);
  return () => { dead = true; ac.abort(); };
}
