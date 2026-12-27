// Unit AI. The same code drives the enemy and any of the player's cards set to AI.
import { COUNTER, H, KITE, RULES, SHIP, W, clamp, RESONANCE, SWEEP, MAP, SAT } from '../core/config';
import { inBld, inForest, inWater, losBlocked, onHill } from './terrain';
import type { Side } from '../core/types';
import { Battle, Unit, msg, active, beginReturn, d2, effD, goTo, launch, maxRange, friendBlocks, nAlive, ship, slotsFree, targetable, useAbility, useLimiter, useOverdrive, useResonance, useSweep, useMap, useSat, visEnemies, same, foeShip } from './battle';

const hyp = Math.hypot;
/** Close to the wanted range. A shooter with a building in the way keeps going until it can see the target. */
function approach(G: Battle, u: Unit, t: Unit, want: number) {
  const ed = effD(u, t), dx = u.x - t.x, dy = u.y - t.y, d = hyp(dx, dy) || 1;
  if (want > 6 && ed <= want + 2 && !u.wp.some(x => x.w.indirect && x.ammo > 0) && losBlocked(G.terr, u.x, u.y, t.x, t.y)) goTo(u, t.x, t.y);
  else if (ed > want + 2) { const r = want + u.rad + t.rad; goTo(u, t.x + (dx / d) * r, t.y + (dy / d) * r); } else { u.tx = u.x; u.ty = u.y; }
  u.tfx = -dx / d; u.tfy = -dy / d;
}
function backOff(u: Unit, t: Unit, dist: number) { const dx = u.x - t.x, dy = u.y - t.y, d = hyp(dx, dy) || 1; goTo(u, u.x + (dx / d) * dist, u.y + (dy / d) * dist); u.tfx = -dx / d; u.tfy = -dy / d; }
/** Go somewhere with nothing to shoot at: look where you are going, and do not shuffle after a goal that only moved a few metres. */
function walk(u: Unit, x: number, y: number) {
  const dx = x - u.x, dy = y - u.y, d = hyp(dx, dy);
  if (!u.moving && d < (u.type === 'hero' ? 18 : 8)) { u.tx = u.x; u.ty = u.y; return; }
  goTo(u, x, y); if (d > 3) { u.tfx = dx / d; u.tfy = dy / d; }
}
function nearest(u: Unit, list: Unit[], maxD: number, bias?: (e: Unit) => number): Unit | null {
  let b: Unit | null = null, bs = 1e9;
  for (const e of list) { const d = effD(u, e); if (d > maxD) continue; const s = d + (bias ? bias(e) : 0); if (s < bs) { bs = s; b = e; } }
  return b;
}
/* ---------- shared picture of the fight, refreshed a few times a second ---------- */
interface Picture { t: number; aimed: Map<number, number>; cx: number[]; cy: number[]; n: number[] } // one entry per side
const pictures = new WeakMap<Battle, Picture>();
function picture(G: Battle): Picture {
  let p = pictures.get(G);
  if (p && G.t - p.t < 0.2) return p;
  p = { t: G.t, aimed: new Map(), cx: [0, 0, 0], cy: [0, 0, 0], n: [0, 0, 0] };
  for (const u of G.U) {
    if ((u.type !== 'sq' && u.type !== 'hero') || !active(u)) continue;
    if (u.target) p.aimed.set(u.target.id, (p.aimed.get(u.target.id) || 0) + 1);
    if (u.type === 'sq' && u.role !== 'support' && u.role !== 'artillery' && u.role !== 'sniper') { p.cx[u.side] += u.x; p.cy[u.side] += u.y; p.n[u.side]++; }
  }
  for (const s of [0, 1, 2] as Side[]) if (p.n[s]) { p.cx[s] /= p.n[s]; p.cy[s] /= p.n[s]; }
  pictures.set(G, p); return p;
}
const strength = (e: Unit) => (e.type === 'sq' ? nAlive(e) / 5 : e.hp / e.max);
/**
 * Shooters close to their range and fire. The one time the smart AI moves a squad that is already in range
 * is when a friendly squad stands in its line of fire: then it sidesteps to the nearest clear spot (cover preferred).
 * Measured: repositioning for cover while able to shoot loses battles, so it is not done.
 */
function engage(G: Battle, u: Unit, t: Unit, want: number) {
  const T = G.terr, reach = want + u.rad + t.rad, here = hyp(u.x - t.x, u.y - t.y);
  const direct = u.type === 'sq' && want > 6 && !u.wp.some(x => x.w.indirect && x.ammo > 0);
  if (!G.smart[u.side] || !direct || here > reach + 2 || losBlocked(T, u.x, u.y, t.x, t.y)) { u.spot = null; return approach(G, u, t, want); }
  const sp = u.spot;
  if (!(sp && sp.tid === t.id && G.t < sp.until && hyp(sp.x - t.x, sp.y - t.y) <= reach + 6)) {
    if (!friendBlocks(G, u, u.x, u.y, t)) { u.spot = null; return approach(G, u, t, want); }
    const base = Math.atan2(u.y - t.y, u.x - t.x); let bs = -1e9, bx = u.x, by = u.y;
    for (const da of [0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) for (const k of [1, 0.8]) {
      const x = t.x + Math.cos(base + da) * reach * k, y = t.y + Math.sin(base + da) * reach * k;
      if (x < 10 || y < 10 || x > W - 10 || y > H - 10 || inBld(T, x, y, u.rad * 0.6 + 5)) continue;
      let s = -hyp(x - u.x, y - u.y) / 8 + (inForest(T, x, y) ? 2 : 0) + (onHill(T, x, y) ? 2 : 0) - (inWater(T, x, y) ? 4 : 0);
      if (losBlocked(T, x, y, t.x, t.y)) s -= 25;
      if (friendBlocks(G, u, x, y, t)) s -= 15;
      if (s > bs) { bs = s; bx = x; by = y; }
    }
    u.spot = { x: bx, y: by, tid: t.id, until: G.t + 3 };
  }
  if (hyp(u.spot!.x - u.x, u.spot!.y - u.y) > 3) goTo(u, u.spot!.x, u.spot!.y); else { u.tx = u.x; u.ty = u.y; }
  const dx = t.x - u.x, dy = t.y - u.y, d = hyp(dx, dy) || 1; u.tfx = dx / d; u.tfy = dy / d;
}

/** Range this unit likes to fight at. */
export function wantRange(u: Unit): number {
  const r = u.wp.filter(x => !x.w.melee && x.ammo > 0), m = maxRange(u);
  if (!r.length || u.role === 'melee') return 2;
  if (u.type === 'hero') { const best = Math.max(...r.map(x => x.w.rng)); return best <= 6 || u.wp[0].w.melee ? 2 : Math.min(best * 0.75, 60); }
  return m * 0.85;
}

/** Pursuit judgement: worth + chance − risk. Used by AI aces and as the recommendation in the player's prompt. */
export function chaseScore(G: Battle, h: Unit, e: Unit): { chase: boolean; score: number; reason: string } {
  const es = ship(G, e.side), far = es ? d2(e, es) : 400;
  const worth = (e.rank >= 5 ? 5 : 3) + (e.rival ? 3 : 0);
  const chance = clamp((h.boost - e.boost) / 6, -2, 2) + (e.hp < e.max * 0.3 ? 2 : e.hp < e.max * 0.6 ? 1 : 0) + (e.focus < e.maxF * 0.2 ? 1 : 0) + (far > 300 ? 2 : far > 150 ? 1 : -1);
  const hurt = (h.hp < h.max * 0.4 ? 3 : h.hp < h.max * 0.7 ? 1 : 0) + (h.focus < h.maxF * 0.35 ? 3 : h.focus < h.maxF * 0.6 ? 1 : 0);
  let guards = 0; for (const o of G.U) if (same(o.side, e.side) && o.type === 'sq' && active(o) && o.vis[h.side] && d2(o, e) < 90) guards++;
  const guns = far < SHIP.aa.rng + 120 ? 2 : 0, aggr = h.aggr === 0 ? 2 : h.aggr === 2 ? -2 : 0;
  const risk = hurt + Math.min(4, guards) + guns + aggr, score = worth + chance - risk - 4;
  const reason = score > 0 ? (e.hp < e.max * 0.3 ? 'target is badly damaged' : far > 300 ? 'target is far from its ship' : 'good odds')
    : hurt >= 3 ? 'your ace is low on HP or Focus' : guns ? 'enemy ship guns are close' : guards >= 2 ? 'enemy squads are covering the retreat' : 'not worth the risk';
  return { chase: score > 0, score, reason };
}

function heroThink(G: Battle, u: Unit): boolean {
  if (u.state === 'docked') {
    const en = visEnemies(G, u.side);
    if (u.held && (G.t > 25 || en.length > 0)) launch(G, u);
    return true;
  }
  if (u.state !== 'idle') return true;
  if (u.chase) { u.target = u.chase.t; return true; }
  const allout = G.stance[u.side] === 'allout', home = ship(G, u.side);
  // The third force has no ship on the field: an ace that is badly hurt breaks off and leaves the way it came.
  if (u.side === 2 || u.flee) { if (!u.withdraw && u.hp < u.max * RULES.thirdLeave) { if (u.abOn) useAbility(G, u); u.withdraw = true; u.target = null; u.order = null; u.chase = null; msg(G, `${u.name} breaks off and leaves the field`); } if (u.withdraw) return true; }
  const hpAt = allout ? 0.1 : [0.55, 0.4, 0.2][u.aggr], fAt = allout ? 0 : [0.35, 0.25, 0.1][u.aggr];
  if (home && (u.hp < u.max * hpAt || u.focus < u.maxF * fAt || (u.fearOn && u.hp < u.max * 0.6))) {
    if (u.abOn) useAbility(G, u);
    beginReturn(G, u, u.hp < u.max * 0.15 && slotsFree(G, u.side) <= 0);
    return true;
  }
  if (u.guard) return true; // keeping itself between its ward and the enemy is done every tick in move(); it shoots whatever comes into range
  if (u.shieldHp > 0 && u.guardCd <= 0 && G.phase === 'fight') {
    // A shield suit looks after whoever near it is in the most trouble.
    let w: Unit | null = null, ws = 0.6;
    for (const o of G.U) {
      if (o === u || !same(o.side, u.side) || (o.type !== 'sq' && o.type !== 'hero') || !active(o) || o.withdraw || o.underT > 2 || d2(u, o) > RULES.guardReach || G.U.some(g => g.guard === o)) continue;
      const s = strength(o); if (s < ws) { ws = s; w = o; }
    }
    if (w) { u.guard = w; u.guardT = RULES.guardT; u.target = null; msg(G, `${u.name} moves to cover ${w.name}`); return true; }
  }
  if (G.smart[u.side] && home) {
    // Break off a duel that is being lost, and do not stay alone in the middle of the enemy.
    const t = u.target;
    if (t && t.type === 'hero' && targetable(t) && effD(u, t) < 70 && u.hp < u.max * 0.7 && u.hp / u.max + 0.25 < t.hp / t.max) { beginReturn(G, u); return true; }
    let foes = 0, friends = 0;
    for (const o of G.U) { if (o.type !== 'sq' || !active(o)) continue; const d = d2(u, o); if (!same(o.side, u.side) && o.vis[u.side] && d < 60) foes++; else if (same(o.side, u.side) && d < 90) friends++; }
    if (foes >= 3 && !friends && !allout && !u.chase) { const p = picture(G); if (p.n[u.side]) { u.target = null; walk(u, p.cx[u.side], p.cy[u.side]); return true; } }
  }
  // Limiter release: when an enemy is close, or the suit is hurt and still fighting
  if (u.lim && u.limCd <= 0 && u.limT <= 0 && u.limX <= 0) {
    const en = visEnemies(G, u.side).filter(e => e.type !== 'ship'), near = nearest(u, en, 400), dn = near ? effD(u, near) : 999;
    if (dn < Math.max(70, maxRange(u) * 0.8) && (u.target || u.chase || dn < 50)) useLimiter(G, u);
  }
  if (u.swp && u.swpCd <= 0 && G.phase === 'fight') useSweep(G, u, SWEEP.aiMin); // only when the beam would cross enough of the enemy
  if (u.wide === 'map' && G.phase === 'fight') useMap(G, u, MAP.aiMin); else if (u.wide === 'sat' && G.phase === 'fight') useSat(G, u, SAT.aiMin);
  // Gen 7 to 10: overdrive when hurt or crowded; the resonance field when friends nearby are under fire or the suit is badly hurt
  if ((u.od && u.odCd <= 0 && u.odT <= 0 && u.odX <= 0) || (u.rs && !u.rsUsed)) {
    const en = visEnemies(G, u.side).filter(e => e.type !== 'ship'), close = en.filter(e => effD(u, e) < Math.max(90, maxRange(u))).length;
    if (u.od && u.odCd <= 0 && u.odT <= 0 && u.odX <= 0 && close >= 1 && (close >= 3 || u.hp < u.max * 0.6)) useOverdrive(G, u);
    if (u.rs && !u.rsUsed && close >= 1) { const mates = G.U.filter(f => same(f.side, u.side) && f !== u && (f.type === 'sq' || f.type === 'hero') && active(f) && d2(f, u) < RESONANCE.rad && f.underT < 1).length; if (mates >= 2 || u.hp < u.max * 0.5) useResonance(G, u); }
  }
  // Abilities
  if (u.ability && u.abCd <= 0) {
    const en = visEnemies(G, u.side).filter(e => e.type !== 'ship'), near = nearest(u, en, 400);
    const dn = near ? effD(u, near) : 999;
    if (u.ability === 'dash' && dn > 8 && dn <= 40) useAbility(G, u);
    else if (u.ability === 'burst' && en.filter(e => effD(u, e) < maxRange(u) * 1.1).length >= 3) useAbility(G, u);
    else if (u.ability === 'overwatch' && near && dn < maxRange(u) * 1.4 && !u.moving) useAbility(G, u);
    else if (u.ability === 'siege' && (u.abOn ? dn > maxRange(u) + 20 : !u.moving && dn < maxRange(u) && dn > 25)) useAbility(G, u);
    else if (u.ability === 'transform' && (u.abOn ? dn < 90 : dn > 200 && hyp(u.tx - u.x, u.ty - u.y) > 150)) useAbility(G, u);
  }
  return false;
}
function collect(G: Battle, u: Unit, en: Unit[]): boolean {
  if (!G.piles.length || u.side !== 0) return false;
  const home = ship(G, 0), left = G.piles.filter(p => !p.taken), threat = nearest(u, en, 100);
  // A full load goes home even with enemies about (unless one is right on top of it); otherwise deal with the threat first.
  if (home && (u.load.length >= u.cap || (!left.length && u.load.length)) && !(threat && effD(u, threat) < 30)) { u.target = null; goTo(u, home.x + 40, home.y + clamp(u.y - home.y, -30, 30)); return true; }
  if (threat) return false;
  if (!u.pile || u.pile.taken) {
    u.pile = null; let bd = 1e9;
    for (const p of left) { const o = p.by && p.by !== u.id ? G.byId.get(p.by) : null; if (o && o.pile === p && active(o)) continue; const d = d2(u, p) - (p.glint ? 150 : 0); if (d < bd) { bd = d; u.pile = p; } }
    if (u.pile) u.pile.by = u.id;
  }
  // Nothing left for this unit to pick up, or the clock is running out: bring home what it has.
  if (home && u.load.length && (!u.pile || G.limit - G.t < 45)) { goTo(u, home.x + 40, home.y + clamp(u.y - home.y, -30, 30)); return true; }
  if (!u.pile) return false;
  if (d2(u, u.pile) < RULES.collectR + u.rad - 3) { u.tx = u.x; u.ty = u.y; } else goTo(u, u.pile.x, u.pile.y);
  return true;
}

export function think(G: Battle, u: Unit) {
  if (G.swarm && u.type === 'hero' && u.side === 0 && u.ref === G.swarm.by && G.swarm.open && u.state === 'idle' && !u.dead) { // the swarm battle: this ace goes for the core
    const core = ship(G, 1); if (core) { walk(u, core.x - core.rad - 8, core.y); if (!u.target || d2(u, u.target) > 40) u.target = null; return; }
  }
  if (G.swarm && u.sw && u.side === 1 && active(u)) { // the swarm goes for the mothership, and for anything that comes close on the way
    const home = ship(G, 0), en = visEnemies(G, 1).filter(e => e.type !== "ship"), n = nearest(u, en, 110);
    if (n) { u.target = n; walk(u, n.x, n.y); } else if (home) { u.target = home; walk(u, home.x + 30, home.y + (u.y - home.y) * 0.3); }
    return;
  }
  if (u.type === 'hero' && heroThink(G, u)) return;
  if (!active(u)) return;
  const st = G.stance[u.side], en = visEnemies(G, u.side), home = ship(G, u.side), foe = foeShip(G, u);
  // Called back: a squad on its last suits pulls out of the battle, but only when a shield suit is free to cover the way out. Only squads on Careful orders do this (they leave with two suits or fewer): measured over 120 battles, calling squads back by default cost one win in five. Nobody leaves an all-out attack.
  if (u.type === 'sq' && G.phase === 'fight' && st !== 'allout' && nAlive(u) > 0 && nAlive(u) < u.suits.length && nAlive(u) <= RULES.pullOut[u.aggr]) {
    let g: Unit | null = null, gd = RULES.guardReach * 1.5;
    for (const o of G.U) { if (!same(o.side, u.side) || o.type !== 'hero' || !o.ai || o.shieldHp <= 0 || !active(o) || o.state !== 'idle' || (o.guard && o.guard.withdraw)) continue; const d = d2(u, o); if (d < gd) { gd = d; g = o; } }
    if (g) { u.withdraw = true; u.pulled = true; u.order = null; u.target = null; g.guard = u; g.guardT = 1e9; g.target = null; msg(G, `${u.name} is pulling out; ${g.name} covers the retreat`); return; }
  }
  // Out of ammunition with nothing to swing: go back to the ship to rearm.
  const guns = u.wp.filter(x => !x.w.melee), dry = guns.length > 0 && guns.every(x => x.ammo <= 0);
  if (home && (dry || (u.resup && guns.some(x => x.ammo < x.max * 0.8)))) { u.resup = true; goTo(u, home.x + (u.side ? -40 : 40), u.y + (home.y - u.y) * 0.5); return; }
  u.resup = false;
  const scrap = st === 'objective' && G.piles.length > 0 && u.side === 0;
  if (scrap && collect(G, u, en)) return;
  // Where this unit stands when it has nothing to shoot at, and how far it may stray.
  let ax = u.ax, ay = u.ay, leash = 70;
  if (scrap) { ax = u.x; ay = u.y; leash = 1e9; } // fight what is in the way from where it stands, then go back to collecting
  else if (st === 'advance' || st === 'allout') { leash = 1e9; if (foe) { ax = foe.x + (u.side ? 70 : -70); ay = u.y + (foe.y - u.y) * 0.15; } else if (en.length) { const t = nearest(u, en, 1e9)!; ax = t.x; ay = t.y; } }
  else if (st === 'fallback' && home) { ax = home.x + (u.side ? -90 : 90); leash = 60; }
  else if (st === 'protect' && home) { ax = home.x + (u.side ? -70 : 70); ay = home.y + clamp(u.ay - home.y, -110, 110); leash = 120; }
  else if (st === 'objective' && G.cps.length) {
    if (!G.smart[u.side]) { const want = G.cps.filter(c => c.owner !== u.side), list = want.length ? want : G.cps, c = list[u.id % list.length]; ax = c.x + ((u.id * 37) % 30) - 15; ay = c.y + ((u.id * 53) % 30) - 15; leash = 90; }
    else {
      // Two points win the count, so the army goes for two in two solid groups and keeps each unit on its point, instead of spreading over all three and reshuffling whenever one changes hands.
      const c = capPoint(G, u), rear = u.role === 'support' || u.role === 'sniper' || u.role === 'artillery';
      ax = c.x + ((u.id * 37) % 30) - 15 + (rear ? (u.side ? 45 : -45) : 0); ay = c.y + ((u.id * 53) % 30) - 15; leash = rear ? 130 : 90; // repair, sniper and artillery squads work from behind the point, not on it
    }
  }
  if (u.type === 'hero' && leash > 1e8 && st !== 'allout') {
    // Aces fight alongside the army instead of racing ahead of it alone.
    let n = 0, sx = 0, sy = 0; for (const o of G.U) if (same(o.side, u.side) && o.type === 'sq' && active(o) && o.role !== 'support' && o.role !== 'artillery' && o.role !== 'sniper') { n++; sx += o.x; sy += o.y; }
    if (n) { ax = sx / n + (u.side ? -25 : 25); ay = sy / n + (u.id % 2 ? 60 : -60); leash = 130; }
  }
  const smart = G.smart[u.side], pic = smart ? picture(G) : null;
  if (pic && leash > 1e8 && st === 'advance' && u.type === 'sq' && pic.n[u.side] > 1 && foe) {
    // March together: nobody runs more than 45 m ahead of the main body while the enemy is still far off.
    const dir = u.side ? -1 : 1, lead = (u.x - pic.cx[u.side]) * dir;
    if (lead > 45 && !nearest(u, en, 200)) { ax = u.x; ay = u.y; }
  }
  const focus = (e: Unit) => (pic ? -30 * (1 - strength(e)) - 8 * Math.min(3, pic.aimed.get(e.id) || 0) : 0);
  const cb = (e: Unit) => focus(e) + (e === u.target ? -25 : 0) + ((COUNTER[u.role] || []).includes(e.role) ? -40 : e.type === 'ship' ? 40 : 0) + (u.type === 'hero' && e.type === 'hero' ? (u.grudge.includes(e.ref) ? -400 : u.fear.includes(e.ref) ? 200 : -60) : 0);
  const R = maxRange(u), inLeash = (e: Unit) => leash > 1e8 || hyp(e.x - ax, e.y - ay) < leash + R;
  const pool = en.filter(inLeash);
  if (u.role === 'support') {
    let f: Unit | null = null, fs = 1e9;
    for (const o of G.U) {
      if (o === u || !same(o.side, u.side) || o.type !== 'sq' || !active(o) || o.role === 'support') continue;
      let dm = 0; for (const q of o.suits) if (!q.dead) dm += q.max - q.hp;
      const s = -dm + d2(u, o) * 0.5; if (s < fs) { fs = s; f = o; }
    }
    if (!f) { const t = nearest(u, pool, 300); if (t) { u.target = t; approach(G, u, t, wantRange(u)); } else walk(u, ax, ay); return; }
    { const bx = home ? home.x : u.side ? W : 0, dx = bx - f.x, dy = (home ? home.y : H / 2) - f.y, d = hyp(dx, dy) || 1; goTo(u, f.x + (dx / d) * 25, f.y + (dy / d) * 25); }
    u.target = nearest(u, en, 40); return;
  }
  if (u.role === 'sniper' || u.role === 'artillery') {
    const t = nearest(u, pool, R + 60, cb) ?? shooter(G, u);
    if (!t) { u.target = null; walk(u, ax, ay); return; }
    u.target = t; const ed = effD(u, t);
    if (ed < 42) backOff(u, t, 40); else if (smart && u.role === 'sniper' && ed <= R * 0.95 && !losBlocked(G.terr, u.x, u.y, t.x, t.y) && friendBlocks(G, u, u.x, u.y, t)) engage(G, u, t, R * 0.85);
    else if (ed > R * 0.95 || (u.role === 'sniper' && losBlocked(G.terr, u.x, u.y, t.x, t.y))) approach(G, u, t, R * 0.85);
    else { u.tx = u.x; u.ty = u.y; const dx = t.x - u.x, dy = t.y - u.y, d = hyp(dx, dy) || 1; u.tfx = dx / d; u.tfy = dy / d; }
    return;
  }
  const aggro = (u.role === 'melee' || u.type === 'hero' ? 230 : 170) + (st === 'allout' ? 120 : 0);
  const t = nearest(u, pool, aggro, u.role === 'melee' ? e => (e.role === 'sniper' || e.role === 'artillery' ? -80 : cb(e)) : cb);
  if (!t) {
    // Shot at from beyond its usual reach: do not stand there. Go for whoever is doing the shooting.
    const a = shooter(G, u);
    if (a) { u.target = a.vis[u.side] ? a : null; if (a.vis[u.side]) engage(G, u, a, wantRange(u)); else goTo(u, a.x, a.y); return; }
    u.target = null; walk(u, ax, ay); return;
  }
  u.target = t;
  if (st === 'fallback' && home && effD(u, t) <= R && hyp(u.x - ax, u.y - ay) > 40) { walk(u, ax, ay); const dx = t.x - u.x, dy = t.y - u.y, d = hyp(dx, dy) || 1; u.tfx = dx / d; u.tfy = dy / d; return; }
  const busy = t.fireT && t.fireT !== u && same(t.fireT.side, u.side);
  if (smart && u.role === 'melee' && busy && effD(u, t) > 25 && (t.type === 'sq' || t.type === 'hero')) goTo(u, t.x - t.fx * (t.rad + u.rad + 2), t.y - t.fy * (t.rad + u.rad + 2)); // come in from behind while it is shooting at someone else
  else if (u.type === 'hero' && (t.type === 'hero' || t.type === 'sq')) aceMove(G, u, t);
  else engage(G, u, t, wantRange(u));
}

/**
 * How an ace fights another unit, the way mobile suits do: never standing still. At range it circles the target and shoots
 * (Awakened and above work round to the target's back); a pilot built for the blade boosts straight in, trades a few blows,
 * then breaks away and comes again; a marksman keeps its distance and backs off when something closes. Which hand weapon is
 * out follows from this (see `fire()` in battle.ts: one hand weapon kind at a time, switching takes a moment).
 */
function aceMove(G: Battle, u: Unit, t: Unit) {
  const hand = u.wp.slice(0, u.hands), gun = hand.filter(x => !x.w.melee && x.ammo > 0), blade = hand.find(x => x.w.melee && x.w.id !== 'knife') ?? hand.find(x => x.w.melee);
  const d = hyp(t.x - u.x, t.y - u.y) || 1, ux = (t.x - u.x) / d, uy = (t.y - u.y) / d, st = u.style;
  const melee = !!blade && (st === 'duelist' || !gun.length || (st === 'raider' && u.duelT <= 0 && u.meleeT >= 0));
  u.tfx = ux; u.tfy = uy;
  if (u.duelT > 0) { goTo(u, u.x + u.dax * (st === 'raider' ? 70 : 40), u.y + u.day * (st === 'raider' ? 70 : 40)); return; } // breaking away (a raider runs right out to range)
  const longest = Math.max(...gun.map(x => x.w.rng), 40);
  if (st === 'shooter') { // keep the distance: back away from whatever comes close, never walk in
    const near = G.U.filter(e => !same(e.side, u.side) && (e.type === 'hero' || e.type === 'sq') && targetable(e) && e.vis[u.side] && hyp(e.x - u.x, e.y - u.y) < longest * 0.55);
    const R = clamp(longest * 0.85, 40, 220);
    // a blade coming for it: boost straight off it, facing it with the guns, and swing round walls and edges. Whoever is quicker decides it.
    const blades = near.filter(e => hyp(e.x - u.x, e.y - u.y) < KITE.near && (e.type === 'hero' ? e.hand === 'm' || e.style === 'duelist' || e.style === 'raider' : e.role === 'melee'));
    const flee = blades.length ? blades : near;
    if (flee.length) {
      let ax = 0, ay = 0; for (const e of flee) { const k = 1 / (hyp(e.x - u.x, e.y - u.y) || 1); ax += (u.x - e.x) * k; ay += (u.y - e.y) * k; }
      const n = hyp(ax, ay) || 1, a0 = Math.atan2(ay / n, ax / n); let best = a0, room = -1;
      for (const da of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) { const a = a0 + da * (u.orbit || 1), px = u.x + Math.cos(a) * KITE.step, py = u.y + Math.sin(a) * KITE.step; const r = Math.min(px, W - px, py, H - py) - Math.abs(da) * 12; if (r > room) { room = r; best = a; } if (r > 30) break; }
      if (blades.length) { u.kiteT = 0.6; if (t !== blades[0] && hyp(blades[0].x - u.x, blades[0].y - u.y) < 30) u.target = blades[0]; }
      goTo(u, u.x + Math.cos(best) * KITE.step, u.y + Math.sin(best) * KITE.step); return;
    }
    if (gun.some(x => x.w.still) && d <= R + 10) { u.tx = u.x; u.ty = u.y; return; } // set still to fire the rifle
    if (d > R + 10) { goTo(u, t.x - ux * R, t.y - uy * R); return; }
    goTo(u, u.x - uy * 12 * (u.orbit || 1), u.y + ux * 12 * (u.orbit || 1)); if (G.t > u.orbitT) { u.orbitT = G.t + 4; u.orbit = -(u.orbit || 1); } return; // edge sideways at range
  }
  if (st === 'heavy') { const R = clamp(longest * 0.7, 30, 160); if (d > R) goTo(u, u.x + ux * 20, u.y + uy * 20); else { u.tx = u.x; u.ty = u.y; } return; } // holds, faces, walks in slowly
  if (melee) {
    if (d < 16 + t.rad) { u.meleeT += 0.5; if (u.meleeT > (st === 'raider' ? 1 : 2.5)) { u.meleeT = 0; u.duelT = st === 'raider' ? 2.5 : 1.5; const s = u.id % 2 ? 1 : -1; u.dax = -ux * 0.6 + -uy * s; u.day = -uy * 0.6 + ux * s; } goTo(u, t.x - ux * 6, t.y - uy * 6); }
    else { u.meleeT = 0; const run = t.type === 'hero' && t.moving && d < 90; if (run) u.rushT = 0.6; const s = run ? 0 : Math.sin(G.t * 1.7 + u.id) * 14; goTo(u, t.x - uy * s, t.y + ux * s); } // weave on the way in; straight after a target that runs, at full boost
    return;
  }
  const R = gun.some(x => x.w.near) ? 14 : clamp(longest * (st === 'caster' ? 0.85 : 0.65), 30, 200); // a scatter gun only pays off close in
  if (gun.some(x => x.w.still)) { if (d > R + 10) goTo(u, t.x - ux * R, t.y - uy * R); else { u.tx = u.x; u.ty = u.y; } return; }
  // circle at range: step round the target, now and then turning the other way; Awakened and above head for its back
  if (G.t > u.orbitT) { u.orbitT = G.t + 3 + (u.id % 3); u.orbit = G.rng.chance(0.35) ? -u.orbit : u.orbit || 1; }
  let ang = Math.atan2(u.y - t.y, u.x - t.x) + u.orbit * (st === 'caster' ? 0.35 : 0.6);
  if (u.human >= 3 && t.type === 'hero') { const back = Math.atan2(-t.fy, -t.fx); const diff = Math.atan2(Math.sin(back - ang), Math.cos(back - ang)); ang += clamp(diff, -0.4, 0.4); }
  goTo(u, t.x + Math.cos(ang) * R, t.y + Math.sin(ang) * R);
}
/** Which capture point a unit works on: the middle one for three units in five, one flank point for the rest. The flank is the one nearer the army when the plan is made. Once both are held and quiet, the flank group goes for the third. */
function capPoint(G: Battle, u: Unit) {
  const s = u.side, pts = [...G.cps].sort((a, b) => a.y - b.y); if (pts.length < 3) return G.cps[u.id % G.cps.length];
  if (G.capPlan[s] < 0) { let n = 0, sy = 0; for (const o of G.U) if (o.side === s && o.type === 'sq' && active(o)) { n++; sy += o.y; } G.capPlan[s] = n && sy / n > H / 2 ? 2 : 0; }
  const mid = pts[1], flank = pts[G.capPlan[s]], third = pts[2 - G.capPlan[s]];
  if (u.id % 5 < 3) return mid;
  const quiet = (c: { x: number; y: number }) => !G.U.some(e => !same(e.side, s) && (e.type === 'sq' || e.type === 'hero') && active(e) && e.vis[s] && hyp(e.x - c.x, e.y - c.y) < 150);
  return mid.owner === s && flank.owner === s && third.owner !== s && quiet(mid) && quiet(flank) ? third : flank;
}
/** The enemy unit that most recently hurt this one, if that was in the last few seconds. */
function shooter(G: Battle, u: Unit): Unit | null {
  let best: Unit | null = null, bt = G.t - 6;
  for (const [id, at] of u.lastHit) { if (at <= bt) continue; const a = G.byId.get(id); if (a && !same(a.side, u.side) && a.type !== 'ship' && targetable(a)) { best = a; bt = at; } }
  return best;
}

/** Cards under the player's direct control only carry out the orders they were given. */
export function manual(G: Battle, u: Unit) {
  if (u.type === 'hero' && u.chase) { u.target = u.chase.t; return; }
  if (!active(u) || u.state !== 'idle') return;
  const o = u.order; if (!o) return;
  if (!targetable(o.t)) { u.order = null; u.target = null; u.tx = u.x; u.ty = u.y; return; }
  u.target = o.t;
  if (o.t.vis[u.side]) approach(G, u, o.t, wantRange(u)); else goTo(u, o.t.x, o.t.y);
}

/** Army-level decision for a side run by the AI: which stance fits the mission and the state of the fight. */
export function commander(G: Battle, s: Side) {
  const home = ship(G, s), str = (side: Side) => G.U.reduce((n, u) => n + (u.side === side && active(u) ? (u.type === 'sq' ? u.suits.filter(q => !q.dead).length : u.type === 'hero' ? 4 : 0) : 0), 0);
  const me = str(s), them = G.U.reduce((n, u) => n + (u.side !== s && targetable(u) && u.vis[s] && u.type === 'sq' ? u.suits.filter(q => !q.dead).length : 0), 0);
  let st = G.stance[s];
  if (G.swarm) st = s === 0 ? 'protect' : 'allout'; // the swarm battle: the line is the mothership
  else if (G.type === 'scrap') st = s === 0 ? 'objective' : 'advance';
  else if (G.cps.length) st = 'objective';
  else if (G.type === 'hold') st = s === 0 ? 'hold' : 'advance';
  else if (home && home.hp < home.max * 0.5 && G.U.some(u => u.side !== s && targetable(u) && u.type !== 'ship' && d2(u, home) < 160)) st = 'protect';
  else st = G.t > 420 ? 'allout' : them > me * 1.5 ? 'hold' : 'advance';
  G.stance[s] = st;
}
