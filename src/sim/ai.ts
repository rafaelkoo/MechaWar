// Unit AI. The same code drives the enemy and any of the player's cards set to AI.
import { COUNTER, FINAL, H, SHIP, W, clamp } from '../core/config';
import { losBlocked } from './terrain';
import type { Side } from '../core/types';
import { Battle, Unit, active, beginReturn, d2, duelBlocked, effD, goTo, launch, maxRange, ship, slotsFree, targetable, useAbility, visEnemies } from './battle';

const hyp = Math.hypot;
/** Close to the wanted range. A shooter with a building in the way keeps going until it can see the target. */
function approach(G: Battle, u: Unit, t: Unit, want: number) {
  const ed = effD(u, t), dx = u.x - t.x, dy = u.y - t.y, d = hyp(dx, dy) || 1;
  if (want > 6 && ed <= want + 2 && !u.wp.some(x => x.w.indirect && x.ammo > 0) && losBlocked(G.terr, u.x, u.y, t.x, t.y)) goTo(u, t.x, t.y);
  else if (ed > want + 2) { const r = want + u.rad + t.rad; goTo(u, t.x + (dx / d) * r, t.y + (dy / d) * r); } else { u.tx = u.x; u.ty = u.y; }
  u.tfx = -dx / d; u.tfy = -dy / d;
}
function backOff(u: Unit, t: Unit, dist: number) { const dx = u.x - t.x, dy = u.y - t.y, d = hyp(dx, dy) || 1; goTo(u, u.x + (dx / d) * dist, u.y + (dy / d) * dist); u.tfx = -dx / d; u.tfy = -dy / d; }
function nearest(u: Unit, list: Unit[], maxD: number, bias?: (e: Unit) => number): Unit | null {
  let b: Unit | null = null, bs = 1e9;
  for (const e of list) { const d = effD(u, e); if (d > maxD) continue; const s = d + (bias ? bias(e) : 0); if (s < bs) { bs = s; b = e; } }
  return b;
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
  let guards = 0; for (const o of G.U) if (o.side === e.side && o.type === 'sq' && active(o) && o.vis[h.side] && d2(o, e) < 90) guards++;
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
  if (u.boss === 'ma') return false;
  if (u.chase) { u.target = u.chase.t; return true; }
  const allout = G.stance[u.side] === 'allout', home = ship(G, u.side);
  const hpAt = allout ? 0.1 : [0.55, 0.4, 0.2][u.aggr], fAt = allout ? 0 : [0.35, 0.25, 0.1][u.aggr];
  if (home && (u.hp < u.max * hpAt || u.focus < u.maxF * fAt || (u.fearOn && u.hp < u.max * 0.6))) {
    if (u.abOn) useAbility(G, u);
    beginReturn(G, u, u.hp < u.max * 0.15 && slotsFree(G, u.side) <= 0);
    return true;
  }
  // Abilities
  if (u.ability && u.abCd <= 0) {
    const en = visEnemies(G, u.side).filter(e => e.type !== 'ship'), near = nearest(u, en, 400);
    const dn = near ? effD(u, near) : 999;
    if (u.ability === 'dash' && dn > 8 && dn <= 40) useAbility(G, u);
    else if (u.ability === 'burst' && en.filter(e => effD(u, e) < 45).length >= 3) useAbility(G, u);
    else if (u.ability === 'overwatch' && near && dn < maxRange(u) * 1.4 && !u.moving) useAbility(G, u);
    else if (u.ability === 'siege' && (u.abOn ? dn > maxRange(u) + 20 : !u.moving && dn < maxRange(u) && dn > 25)) useAbility(G, u);
    else if (u.ability === 'transform' && (u.abOn ? dn < 90 : dn > 200 && hyp(u.tx - u.x, u.ty - u.y) > 150)) useAbility(G, u);
  }
  return false;
}
function collect(G: Battle, u: Unit, en: Unit[]): boolean {
  if (!G.piles.length || u.side !== 0) return false;
  if (nearest(u, en, 90)) return false;
  const home = ship(G, 0), left = G.piles.filter(p => !p.taken);
  if (u.load.length >= u.cap || (!left.length && u.load.length)) { if (home) goTo(u, home.x + 40, home.y + clamp(u.y - home.y, -30, 30)); return true; }
  if (!u.pile || u.pile.taken) {
    u.pile = null; let bd = 1e9;
    for (const p of left) { if (p.by && p.by !== u.id && G.byId.get(p.by)?.pile === p) continue; const d = d2(u, p) - (p.glint ? 150 : 0); if (d < bd) { bd = d; u.pile = p; } }
    if (u.pile) u.pile.by = u.id;
  }
  if (!u.pile) return false;
  goTo(u, u.pile.x, u.pile.y); return true;
}

export function think(G: Battle, u: Unit) {
  if (u.type === 'hero' && heroThink(G, u)) return;
  if (!active(u)) return;
  if (G.duel && (u.id === G.duel.a || u.id === G.duel.b)) {
    const opp = G.byId.get(u.id === G.duel.a ? G.duel.b : G.duel.a);
    if (opp && targetable(opp)) { u.target = opp; approach(G, u, opp, wantRange(u)); return; }
  }
  if (G.sw?.active && G.sw.laneY >= 0 && Math.abs(u.y - G.sw.laneY) <= FINAL.sw.halfW + u.rad + 10) {
    const dir = u.y < G.sw.laneY ? -1 : 1;
    goTo(u, u.x, clamp(G.sw.laneY + dir * (FINAL.sw.halfW + 22), 20, H - 20));
    return;
  }
  const st = G.stance[u.side], en = visEnemies(G, u.side).filter(e => !duelBlocked(G, u, e)), home = ship(G, u.side), foe = ship(G, (1 - u.side) as Side);
  // Out of ammunition with nothing to swing: go back to the ship to rearm.
  const guns = u.wp.filter(x => !x.w.melee), dry = guns.length > 0 && guns.every(x => x.ammo <= 0);
  if (home && (dry || (u.resup && guns.some(x => x.ammo < x.max * 0.8)))) { u.resup = true; goTo(u, home.x + (u.side ? -40 : 40), u.y + (home.y - u.y) * 0.5); return; }
  u.resup = false;
  if (st === 'objective' && collect(G, u, en)) return;
  // Where this unit stands when it has nothing to shoot at, and how far it may stray.
  let ax = u.ax, ay = u.ay, leash = 70;
  if (st === 'advance' || st === 'allout') { leash = 1e9; if (foe) { ax = foe.x + (u.side ? 70 : -70); ay = u.y + (foe.y - u.y) * 0.15; } else if (en.length) { const t = nearest(u, en, 1e9)!; ax = t.x; ay = t.y; } }
  else if (st === 'fallback' && home) { ax = home.x + (u.side ? -90 : 90); leash = 60; }
  else if (st === 'protect' && home) { ax = home.x + (u.side ? -70 : 70); ay = home.y + clamp(u.ay - home.y, -110, 110); leash = 120; }
  else if (st === 'objective' && G.cps.length) {
    const want = G.cps.filter(c => c.owner !== u.side), list = want.length ? want : G.cps, c = list[u.id % list.length];
    ax = c.x + ((u.id * 37) % 30) - 15; ay = c.y + ((u.id * 53) % 30) - 15; leash = 90;
  }
  if (u.type === 'hero' && leash > 1e8 && st !== 'allout') {
    // Aces fight alongside the army instead of racing ahead of it alone.
    let n = 0, sx = 0, sy = 0; for (const o of G.U) if (o.side === u.side && o.type === 'sq' && active(o) && o.role !== 'support' && o.role !== 'artillery' && o.role !== 'sniper') { n++; sx += o.x; sy += o.y; }
    if (n) { ax = sx / n + (u.side ? -25 : 25); ay = sy / n + (u.id % 2 ? 60 : -60); leash = 130; }
  }
  const cb = (e: Unit) => ((COUNTER[u.role] || []).includes(e.role) ? -40 : e.type === 'ship' ? 40 : 0) + (u.type === 'hero' && e.type === 'hero' ? (u.grudge.includes(e.ref) ? -400 : u.fear.includes(e.ref) ? 200 : -60) : 0);
  const R = maxRange(u), inLeash = (e: Unit) => leash > 1e8 || hyp(e.x - ax, e.y - ay) < leash + R;
  const pool = en.filter(inLeash);
  if (u.role === 'support') {
    let f: Unit | null = null, fs = 1e9;
    for (const o of G.U) {
      if (o === u || o.side !== u.side || o.type !== 'sq' || !active(o) || o.role === 'support') continue;
      let dm = 0; for (const q of o.suits) if (!q.dead) dm += q.max - q.hp;
      const s = -dm + d2(u, o) * 0.5; if (s < fs) { fs = s; f = o; }
    }
    if (!f) { const t = nearest(u, pool, 300); if (t) { u.target = t; approach(G, u, t, wantRange(u)); } else goTo(u, ax, ay); return; }
    { const bx = home ? home.x : u.side ? W : 0, dx = bx - f.x, dy = (home ? home.y : H / 2) - f.y, d = hyp(dx, dy) || 1; goTo(u, f.x + (dx / d) * 25, f.y + (dy / d) * 25); }
    u.target = nearest(u, en, 40); return;
  }
  if (u.role === 'sniper' || u.role === 'artillery') {
    const t = nearest(u, pool, R + 60, cb);
    if (!t) { u.target = null; goTo(u, ax, ay); return; }
    u.target = t; const ed = effD(u, t);
    if (ed < 42) backOff(u, t, 40); else if (ed > R * 0.95 || (u.role === 'sniper' && losBlocked(G.terr, u.x, u.y, t.x, t.y))) approach(G, u, t, R * 0.85);
    else { u.tx = u.x; u.ty = u.y; const dx = t.x - u.x, dy = t.y - u.y, d = hyp(dx, dy) || 1; u.tfx = dx / d; u.tfy = dy / d; }
    return;
  }
  if (u.pack === 'tristar') {
    const lead = G.U.find(x => x.side === u.side && x.pack === 'tristar' && targetable(x) && x.target && targetable(x.target) && !duelBlocked(G, u, x.target));
    if (lead && lead !== u && lead.target) { u.target = lead.target; approach(G, u, lead.target, wantRange(u)); return; }
  }
  const aggro = (u.role === 'melee' || u.type === 'hero' ? 230 : 170) + (st === 'allout' ? 120 : 0);
  const t = nearest(u, pool, aggro, u.role === 'melee' ? e => (e.role === 'sniper' || e.role === 'artillery' ? -80 : cb(e)) : cb);
  if (t) { u.target = t; approach(G, u, t, wantRange(u)); } else { u.target = null; goTo(u, ax, ay); }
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
  if (G.type === 'scrap') st = s === 0 ? 'objective' : 'advance';
  else if (G.cps.length) st = 'objective';
  else if (G.type === 'hold') st = s === 0 ? 'hold' : 'advance';
  else if (home && home.hp < home.max * 0.5 && G.U.some(u => u.side !== s && targetable(u) && u.type !== 'ship' && d2(u, home) < 160)) st = 'protect';
  else st = G.t > 420 ? 'allout' : them > me * 1.5 ? 'hold' : 'advance';
  G.stance[s] = st;
}
