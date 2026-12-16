// The battle simulation. Pure rules: no drawing, no DOM. The renderer only reads this state,
// so battles can be run headless (tests, AI vs AI) and the renderer can be swapped later.
import { ABILITY_CD, ASSIST, DT, FINAL, FRAMES, H, KILL_XP, RNG, RULES, SHIP, TURRET, VARIANTS, W, WEAPONS, WEAPON_TIER, clamp, curve } from '../core/config';
import type { ArmyDef, BattleResult, Duel, HeroDef, Loot, MType, Method, Pursuit, Rec, Side, SquadDef, Stance, Stats, UnitResult, Weapon } from '../core/types';
import { Terrain, inBld, inForest, inWater, losBlocked, onHill, waypoint } from './terrain';
import { chaseScore, commander, manual, think } from './ai';

export type UType = 'sq' | 'hero' | 'ship' | 'turret' | 'core';
export interface SuitRT { hp: number; max: number; x: number; y: number; dead: boolean }
export interface WInst { w: Weapon; ammo: number; max: number; carry: number; dmg: number; att: number; prec: number }
export interface Pile { x: number; y: number; loot: Loot; taken: boolean; by: number; prog: number; glint: boolean }
export interface CP { x: number; y: number; owner: -1 | 0 | 1; prog: number }
export interface Prompt { hero: Unit; target: Unit; chase: boolean; reason: string; t: number; kind?: 'pursuit' | 'duel' }
export interface Fx { k: 'shot' | 'slash' | 'boom' | 'mark' | 'txt' | 'trail'; x: number; y: number; x2: number; y2: number; r: number; s: string; col: string; ttl: number; max: number }
export interface Unit {
  id: number; side: Side; type: UType; name: string; role: string; ref: string; kind: string; sqRank: number;
  x: number; y: number; fx: number; fy: number; tx: number; ty: number; tfx: number; tfy: number; ax: number; ay: number;
  rad: number; speed: number; boost: number; moving: boolean; wp: WInst[]; arm: number; tier: number; mob: number; st: Stats; rank: number;
  attMod: number; defMod: number; hp: number; max: number; suits: SuitRT[];
  morale: number; routing: boolean; routs: number; rallyT: number; gone: boolean; dead: boolean; kia: boolean; ejected: boolean; crashed: boolean; injured: boolean; eliteKia: boolean;
  focus: number; maxF: number; heat: number; hot: boolean; state: 'idle' | 'returning' | 'docked'; held: boolean; emergency: boolean; dockT: number; waitT: number; burnT: number; wx: number; wy: number; wgx: number; wgy: number; wT: number;
  order: { k: 'attack'; t: Unit } | null; target: Unit | null; fireT: Unit | null; chase: { t: Unit; minD: number; minT: number } | null;
  ai: boolean; aggr: number; pursuit: Pursuit; resup: boolean;
  firedT: number; underT: number; flankT: number; flankL: number; headT: number; backT: number; slowT: number; stunT: number; aiT: number; scanT: number;
  engaged: boolean; auraOn: boolean; fearOn: boolean; awake: boolean;
  sight: number; repair: number; shield: boolean; elite: boolean; aura: number; rival: boolean; col: string;
  ability: string | null; abLvl: number; abCd: number; abOn: boolean; abT: number;
  grudge: string[]; fear: string[]; adapted: Method[]; tri: Partial<Record<Method, number>>; traits: string[]; shots: number; counterT: number; lastM: Method;
  load: Loot[]; cap: number; pile: Pile | null; lastHit: Map<number, number>; att: Map<number, number>; vis: [boolean, boolean]; rec: Rec; canT: number;
  boss?: 'ma' | 'leader'; pack?: string; chargeT: number;
}
export interface BattleSetup {
  seed: number; terrain: Terrain; type: MType; armies: [ArmyDef, ArmyDef]; cps?: [number, number][]; piles?: { x: number; y: number; loot: Loot }[];
  events?: { t: number; army: ArmyDef; msg: string }[]; fx?: boolean; cmdAI?: [boolean, boolean]; stance?: [Stance, Stance]; skipDeploy?: boolean; holdT?: number;
}
export interface Battle {
  t: number; nid: number; rng: RNG; U: Unit[]; byId: Map<number, Unit>; FX: Fx[]; fx: boolean; terr: Terrain; type: MType; phase: 'deploy' | 'fight';
  over: { outcome: BattleResult['outcome']; why: string } | null; stance: [Stance, Stance]; cmdAI: [boolean, boolean]; cmdT: number; visT: number;
  msgs: { s: string; t: number }[]; prompts: Prompt[]; cps: CP[]; score: [number, number]; piles: Pile[]; banked: Loot[];
  events: { t: number; army: ArmyDef; msg: string }[]; duels: Duel[]; blocks: [number[], number[]]; holdT: number; limit: number;
  sw?: { coreId: number; t: number; shots: number; laneY: number; active: boolean };
  duel?: { a: number; b: number; x: number; y: number; r: number; t: number };
  maDown: boolean; swDown: boolean;
}

/* ---------- small helpers ---------- */
const hyp = Math.hypot;
export const d2 = (a: { x: number; y: number }, b: { x: number; y: number }) => hyp(a.x - b.x, a.y - b.y);
export const effD = (a: Unit, b: Unit) => Math.max(0, d2(a, b) - a.rad - b.rad);
export const nAlive = (u: Unit) => { let n = 0; for (const s of u.suits) if (!s.dead) n++; return n; };
export function alive(u: Unit): boolean { return u.type === 'sq' ? !u.gone && u.suits.some(s => !s.dead) : !u.dead && u.hp > 0; }
/** On the field and able to be shot at (not inside the mothership). */
export const targetable = (u: Unit) => alive(u) && u.state !== 'docked';
/** Able to act on orders. */
export const active = (u: Unit) => targetable(u) && !u.routing;
export const ship = (G: Battle, s: Side) => G.U.find(u => u.type === 'ship' && u.side === s && u.hp > 0);
export const visEnemies = (G: Battle, side: Side) => G.U.filter(u => u.side !== side && targetable(u) && u.vis[side] && (u.type !== 'turret' || u.awake));
export function duelBlocked(G: Battle, a: Unit, t: Unit): boolean {
  if (!G.duel) return false;
  const { a: da, b: db } = G.duel;
  const inDuel = (u: Unit) => u.id === da || u.id === db;
  return inDuel(t) && !inDuel(a);
}
export const focusPen = (h: Unit) => (h.maxF ? Math.floor((1 - h.focus / h.maxF) / RULES.focusPenStep + 1e-6) : 0);
export function heavyFire(G: Battle, s: Unit): boolean { let n = 0; for (const [, t] of s.att) if (G.t - t < SHIP.heavyFireWindow) n++; return n >= SHIP.heavyFireUnits; }
export function slotsFree(G: Battle, side: Side): number {
  const used = G.U.filter(u => u.side === side && u.type === 'hero' && !u.dead && u.state === 'docked').length;
  return SHIP.slots - used - G.blocks[side].filter(t => t > G.t).length;
}
export function maxRange(u: Unit): number { let m = 0; for (const x of u.wp) if (x.ammo > 0) m = Math.max(m, x.w.rng); return m; }
export function msg(G: Battle, s: string) { G.msgs.push({ s, t: G.t }); if (G.msgs.length > 40) G.msgs.shift(); }
function fx(G: Battle, f: Partial<Fx> & { k: Fx['k']; ttl: number }) { if (G.fx && G.FX.length < 800) G.FX.push({ x: 0, y: 0, x2: 0, y2: 0, r: 0, s: '', col: '#fff', max: f.ttl, ...f }); }
const newRec = (): Rec => ({ kills: [0, 0, 0, 0, 0, 0], killXP: 0, assistXP: 0, taken: 0, dmg: { melee: 0, rifle: 0, sniper: 0, artillery: 0 }, flank: 0, total: 0, hits: 0, weak: 0, dodged: 0, shotAt: 0, minHp: 1, lost: 0, heroKills: [], part: false });
const sideName = (G: Battle, s: Side) => (s === 0 ? 'Your' : 'Enemy');

/* ---------- building units ---------- */
function base(G: Battle, side: Side, type: UType, name: string, x: number, y: number): Unit {
  const f = side ? -1 : 1;
  const u: Unit = {
    id: ++G.nid, side, type, name, role: '', ref: '', kind: '', sqRank: 0, x, y, fx: f, fy: 0, tx: x, ty: y, tfx: f, tfy: 0, ax: x, ay: y,
    rad: 10, speed: 0, boost: 0, moving: false, wp: [], arm: 0, tier: 1, mob: 0, st: { re: 3, pi: 3, sh: 3, me: 3, en: 3, co: 0 }, rank: 1,
    attMod: 0, defMod: 0, hp: 1, max: 1, suits: [], morale: 100, routing: false, routs: 0, rallyT: 0, gone: false, dead: false, kia: false, ejected: false, crashed: false, injured: false, eliteKia: false,
    focus: 0, maxF: 0, heat: 0, hot: false, state: 'idle', held: false, emergency: false, dockT: 0, waitT: 0, burnT: 0, wx: x, wy: y, wgx: -999, wgy: -999, wT: 0, order: null, target: null, fireT: null, chase: null,
    ai: true, aggr: 1, pursuit: 'judge', resup: false, firedT: 0, underT: 99, flankT: 0, flankL: 0, headT: 0, backT: 0, slowT: 0, stunT: 0, aiT: G.rng.next() * 0.5, scanT: 0,
    engaged: false, auraOn: false, fearOn: false, awake: true, sight: 80, repair: 0, shield: false, elite: false, aura: 0, rival: false, col: '',
    ability: null, abLvl: 0, abCd: 0, abOn: false, abT: 0, grudge: [], fear: [], adapted: [], tri: {}, traits: [], shots: 0, counterT: 0, lastM: 'rifle',
    load: [], cap: 0, pile: null, lastHit: new Map(), att: new Map(), vis: [side === 0, side === 1], rec: newRec(), canT: 2, chargeT: 0,
  };
  G.U.push(u); G.byId.set(u.id, u); return u;
}
const wi = (w: Weapon, n = 1, dmg = 1, att = 0, prec = 0): WInst => ({ w, ammo: w.ammo * n, max: w.ammo * n, carry: 0, dmg, att, prec });
function mkSquad(G: Battle, side: Side, d: SquadDef, x: number, y: number): Unit {
  const v = VARIANTS[d.variant], f = FRAMES[v.fr], s = 3 + d.rank, u = base(G, side, 'sq', d.name, x, y);
  Object.assign(u, { role: v.role, ref: d.ref, kind: d.variant, sqRank: d.rank, arm: f.arm + (v.armB || 0), tier: f.tier + (v.armB ? 1 : 0), mob: f.mob, speed: f.walk, boost: f.walk,
    st: { re: s, pi: s, sh: s, me: s, en: s, co: 0 }, rank: d.elite ? 3 : Math.min(3, 1 + d.rank), sight: v.role === 'sniper' ? 120 : 80, repair: v.repair || 0, shield: !!v.shield,
    elite: !!d.elite, aura: d.elite ? RULES.auraBase + d.elite.co * RULES.auraPer : 0, ai: d.ai, aggr: d.aggr, cap: 3 });
  u.wp = v.w.map(id => wi(WEAPONS[id], d.suits));
  for (let i = 0; i < d.suits; i++) u.suits.push({ hp: f.hp, max: f.hp, x, y: y + (i - 2) * 7, dead: false });
  u.max = u.hp = f.hp * d.suits;
  return u;
}
function mkHero(G: Battle, side: Side, d: HeroDef, x: number, y: number): Unit {
  const u = base(G, side, 'hero', d.name, x, y), sp = d.spec, st = { ...d.stats };
  for (const k of Object.keys(st) as (keyof Stats)[]) st[k] = Math.floor(st[k]);
  if ((d.tri.melee || 0) >= 3) st.me += 2;
  if ((d.tri.rifle || 0) >= 3 || (d.tri.sniper || 0) >= 3 || (d.tri.artillery || 0) >= 3) st.sh += 2;
  Object.assign(u, { role: 'ace', ref: d.ref, kind: d.look, rad: d.boss === 'ma' ? FINAL.ma.rad : 3, arm: sp.arm, tier: sp.tier, mob: sp.mob, speed: sp.walk, boost: sp.boost, st, rank: d.rank, attMod: sp.attMod, defMod: sp.defMod,
    max: sp.hp, hp: Math.max(1, sp.hp * d.hpPct), maxF: d.boss === 'ma' ? 0 : st.en * 10 + (d.traits.includes('Iron nerves') ? 15 : 0), sight: sp.sight, repair: sp.selfRepair, shield: sp.shield,
    ability: sp.abLvl > 0 ? sp.ability : null, abLvl: sp.abLvl, grudge: d.grudge, fear: d.fear, adapted: d.adapted, tri: d.tri, traits: d.traits, ai: d.ai, aggr: d.aggr, pursuit: d.pursuit,
    rival: d.rival, col: d.col, aura: d.aura ? RULES.auraBase + st.co * RULES.auraPer : 0, cap: 1, boss: d.boss, pack: d.pack });
  u.focus = u.maxF;
  u.wp = d.boss === 'ma' ? [wi(FINAL.ma.mega), wi(FINAL.ma.spread)] : sp.weapons.map(ws => { const w = WEAPONS[ws.id], t = WEAPON_TIER[ws.tier]!, tr = d.tri[w.method] || 0; return wi(w, 1, t.dmg * (tr >= 1 ? 1.15 : 1), t.att + (tr >= 1 ? 1 : 0), tr >= 2 ? 2 : 0); });
  if (d.held) { u.state = 'docked'; u.held = true; }
  if (d.boss === 'leader' && G.phase === 'fight') offerLeaderDuel(G, u);
  return u;
}
function mkCore(G: Battle): Unit {
  const u = base(G, 1, 'core', FINAL.sw.name, FINAL.sw.x, FINAL.sw.y);
  Object.assign(u, { hp: FINAL.sw.hp, max: FINAL.sw.hp, arm: FINAL.sw.arm, tier: 4, rad: FINAL.sw.rad, sight: 100, vis: [true, true] });
  return u;
}
function mkShip(G: Battle, side: Side): Unit {
  const u = base(G, side, 'ship', side ? 'Enemy mothership' : 'Your mothership', side ? W - 60 : 60, H / 2);
  Object.assign(u, { hp: SHIP.hp, max: SHIP.hp, arm: SHIP.arm, tier: 5, rad: 28, sight: 150, vis: [true, true], wp: [wi(SHIP.aa, 4), wi(SHIP.cannon, 2)] });
  return u;
}
function mkTurret(G: Battle, x: number, y: number): Unit {
  const u = base(G, 1, 'turret', 'Old turret', x, y);
  Object.assign(u, { hp: TURRET.hp, max: TURRET.hp, arm: TURRET.arm, tier: 3, rad: 5, sight: 90, awake: false, wp: [wi(TURRET.gun, 1)] });
  return u;
}
/** Default positions: fighters in front, shooters and support behind, aces on the wings. */
function placeArmy(G: Battle, side: Side, a: ArmyDef, edge = false) {
  const mx = (x: number) => (side ? W - x : x), front: SquadDef[] = [], back: SquadDef[] = [];
  for (const s of a.squads) (['sniper', 'artillery', 'support'].includes(VARIANTS[s.variant].role) ? back : front).push(s);
  const col = (l: SquadDef[], x: number) => l.forEach((s, i) => {
    const per = 14, c = Math.floor(i / per), n = Math.min(per, l.length - c * per), y = H / 2 + ((i % per) - (n - 1) / 2) * 38;
    mkSquad(G, side, s, s.x ?? mx(edge ? x - 190 : x - c * 34), s.y ?? clamp(y, 30, H - 30));
  });
  col(front, 235); col(back, 165);
  a.heroes.forEach((h, i) => mkHero(G, side, h, h.x ?? mx(edge ? 20 : 200), h.y ?? clamp(H / 2 + (i % 2 ? 1 : -1) * (150 + Math.floor(i / 2) * 40), 30, H - 30)));
}

export function createBattle(s: BattleSetup): Battle {
  const G: Battle = {
    t: 0, nid: 0, rng: new RNG(s.seed), U: [], byId: new Map(), FX: [], fx: s.fx ?? false, terr: s.terrain, type: s.type, phase: s.skipDeploy ? 'fight' : 'deploy', over: null,
    stance: s.stance ?? ['advance', 'advance'], cmdAI: s.cmdAI ?? [false, true], cmdT: 0, visT: 0, msgs: [], prompts: [],
    cps: (s.cps ?? []).map(c => ({ x: c[0], y: c[1], owner: -1, prog: 0 })), score: [0, 0],
    piles: (s.piles ?? []).map(p => ({ ...p, taken: false, by: 0, prog: 0, glint: false })), banked: [],
    events: [...(s.events ?? [])].sort((a, b) => a.t - b.t), duels: [], blocks: [[], []], holdT: s.holdT ?? RULES.holdT, limit: s.type === 'scrap' ? RULES.scrapT : RULES.limit,
    maDown: false, swDown: false,
  };
  for (const side of [0, 1] as Side[]) {
    const a = s.armies[side];
    if (a.ship) mkShip(G, side);
    placeArmy(G, side, a);
    for (const t of a.turrets ?? []) mkTurret(G, t[0], t[1]);
    if (side === 1 && a.superweapon) { const core = mkCore(G); G.sw = { coreId: core.id, t: 0, shots: 0, laneY: -1, active: true }; }
  }
  updVis(G);
  return G;
}
export function startFight(G: Battle) { G.phase = 'fight'; for (const u of G.U) { u.tx = u.ax = u.x; u.ty = u.ay = u.y; } updVis(G); }

/* ---------- sight ---------- */
function updVis(G: Battle) {
  const T = G.terr;
  for (const u of G.U) {
    if (u.type === 'ship') continue;
    const o = (1 - u.side) as Side; u.vis[u.side] = true;
    if (!targetable(u)) { u.vis[o] = false; continue; }
    const hid = u.type !== 'turret' && inForest(T, u.x, u.y) && u.firedT <= 0; let v = false;
    for (const w of G.U) {
      if (w.side !== o || !targetable(w)) continue;
      const d = d2(u, w), hill = w.type !== 'ship' && onHill(T, w.x, w.y);
      if (d > w.sight + (hill ? 40 : 0) + u.rad) continue;
      if (hid && d > 30 + u.rad && !hill) continue;
      if (losBlocked(T, w.x, w.y, u.x, u.y)) continue;
      v = true; break;
    }
    u.vis[o] = v;
  }
  // Elite auras and fear are refreshed on the same slow clock.
  for (const u of G.U) {
    if (u.type !== 'sq' && u.type !== 'hero') continue;
    u.auraOn = false; u.fearOn = false;
    if (!targetable(u)) continue;
    for (const o of G.U) {
      if (!targetable(o) || o === u) continue;
      if (o.side === u.side && o.aura && !o.routing && d2(u, o) < o.aura) u.auraOn = true;
      if (o.side !== u.side && o.type === 'hero' && u.fear.includes(o.ref) && d2(u, o) < RULES.fearRange) u.fearOn = true;
    }
  }
}

/* ---------- hit model ---------- */
/** 0 = hit from the front, 1 = side, 2 = rear. */
function flankOf(a: Unit, t: Unit): number { const dx = a.x - t.x, dy = a.y - t.y, d = hyp(dx, dy) || 1, dot = (dx * t.fx + dy * t.fy) / d; return dot > 0.5 ? 0 : dot < -0.5 ? 2 : 1; }
export function attScore(G: Battle, a: Unit, x: WInst, t: Unit): number {
  const w = x.w;
  if (w.fixed !== undefined) return w.fixed;
  let s = (w.melee ? a.st.me : a.st.sh) + w.att + x.att + a.attMod;
  if (!w.melee && onHill(G.terr, a.x, a.y) && !onHill(G.terr, t.x, t.y)) s += 1;
  if (!w.melee && a.engaged) s -= 2;
  if (a.headT > 0) s -= 2;
  if (a.routing) s -= 3;
  if (a.state === 'returning') s -= RULES.retreatAtt;
  if (a.fearOn) s -= 3;
  if (a.type === 'hero') {
    if (a.grudge.includes(t.ref)) s += 2;
    if (t.type === 'hero' && a.traits.includes('Hunter')) s += 1;
    if (a.traits.includes(w.melee ? 'Duelist' : 'Gunner')) s += 1;
    if (a.abT > 0 && a.ability === 'overwatch' && !w.melee) s += 3;
    if (w.method === 'sniper' && (a.tri.sniper || 0) >= 2 && a.firedT <= 0) s += 6; // tailor-made rifle: the first shot from a quiet gun
    if (w.method === 'artillery' && (a.tri.artillery || 0) >= 2) s += 1;
  }
  return s;
}
export function defScore(G: Battle, t: Unit, a: Unit, w: Weapon): number {
  if (t.type === 'ship' || t.type === 'turret' || t.type === 'core') return 0;
  let d = t.st.re + t.mob + t.defMod;
  if (!w.melee && inForest(G.terr, t.x, t.y)) d += 2;
  if (t.shield && flankOf(a, t) === 0) d += 2;
  if (t.type === 'hero') {
    d -= focusPen(t);
    if (t.state === 'returning') d -= RULES.retreatDef;
    if (t.abOn && t.ability === 'siege') d -= 2;
    if (t.traits.includes('Survivor') && t.hp < t.max / 2) d += 1;
  }
  if (t.adapted.includes(w.method)) d += 2;
  if (t.backT > 0) d -= 2;
  if (t.routing) d -= 2;
  if (t.stunT > 0) d -= 4;
  if (t.hot) d -= 1;
  if (t.fearOn) d -= 3;
  if (t.auraOn) d += 1;
  return d;
}
function credit(G: Battle, a: Unit, t: Unit, cls: number) {
  a.rec.kills[cls]++; a.rec.killXP += KILL_XP[cls];
  for (const [id, at] of t.lastHit) if (id !== a.id && G.t - at < 10) { const o = G.byId.get(id); if (o && o.side === a.side) o.rec.assistXP += KILL_XP[cls] * ASSIST; }
}
function duel(G: Battle, win: Unit, lose: Unit, method: Method, kind: Duel['kind']) {
  if (win.type !== 'hero' || lose.type !== 'hero') return;
  const old = G.duels.find(d => d.win === win.ref && d.lose === lose.ref);
  if (old) { if (kind === 'destroyed') old.kind = kind; return; }
  G.duels.push({ win: win.ref, lose: lose.ref, method, kind });
}
function moraleAll(G: Battle, side: Side, d: number) { for (const u of G.U) if (u.side === side && u.type === 'sq' && alive(u)) u.morale = clamp(u.morale + d, 0, 100); }
function heroDown(G: Battle, t: Unit, a: Unit, dmg: number, w: Weapon) {
  t.dead = true; t.hp = 0; t.chase = null;
  if (t.boss === 'ma') { G.maDown = true; t.ejected = false; t.kia = true; fx(G, { k: 'boom', x: t.x, y: t.y, r: 30, ttl: 1.0 }); msg(G, `${t.name} destroyed!`); credit(G, a, t, 5); moraleAll(G, t.side, -20); moraleAll(G, a.side, 15); return; }
  const ok = G.rng.next() < curve(RULES.ejectBase + t.rank + (t.traits.includes('Unkillable') ? 2 : 0) - (4 + Math.min(4, dmg / 25)));
  t.ejected = ok; t.kia = !ok;
  fx(G, { k: 'boom', x: t.x, y: t.y, r: 16, ttl: 0.7 });
  msg(G, `${t.name} was shot down — ${ok ? 'the pilot ejected' : 'no ejection seen'}`);
  credit(G, a, t, t.rank >= 5 ? 5 : 4);
  if (a.type === 'hero') { a.rec.heroKills.push(t.ref); duel(G, a, t, w.method, 'destroyed'); }
  moraleAll(G, t.side, -10); moraleAll(G, a.side, 10);
}
function applyDamage(G: Battle, t: Unit, dmg: number, a: Unit, w: Weapon, rand: boolean) {
  if (!alive(t)) return;
  t.rec.taken += dmg; t.rec.part = true; a.rec.part = true; t.lastHit.set(a.id, G.t); t.lastM = w.method;
  if (t.type === 'ship') {
    const before = t.hp; t.hp -= dmg;
    if (t.hp <= 0) { t.hp = 0; t.dead = true; fx(G, { k: 'boom', x: t.x, y: t.y, r: 44, ttl: 1.2 }); msg(G, `${t.name} destroyed!`); }
    else if (before >= t.max / 2 && t.hp < t.max / 2) { moraleAll(G, t.side, -RULES.moraleShip); msg(G, `${t.name} is below half strength`); }
    return;
  }
  if (t.type === 'turret') { t.hp -= dmg; if (t.hp <= 0) { t.dead = true; fx(G, { k: 'boom', x: t.x, y: t.y, r: 8, ttl: 0.6 }); credit(G, a, t, 1); } return; }
  if (t.type === 'core') {
    t.hp -= dmg;
    if (t.hp <= 0) {
      t.hp = 0; t.dead = true; G.swDown = true;
      if (G.sw) G.sw.active = false;
      fx(G, { k: 'boom', x: t.x, y: t.y, r: 36, ttl: 1.1 });
      moraleAll(G, 1, FINAL.sw.moraleBreak);
      msg(G, `${FINAL.sw.name} core destroyed! Enemy morale shaken!`);
      const leadEv = G.events.find(ev => ev.army.heroes.some(h => h.boss === 'leader'));
      if (leadEv) { leadEv.t = Math.min(leadEv.t, G.t + 45); G.events.sort((x, y) => x.t - y.t); }
    }
    return;
  }
  if (t.type === 'hero') { t.hp -= dmg; t.rec.minHp = Math.min(t.rec.minHp, Math.max(0, t.hp) / t.max); if (t.hp <= 0) heroDown(G, t, a, dmg, w); return; }
  const al = t.suits.filter(s => !s.dead); if (!al.length) return;
  const s = rand ? al[G.rng.int(al.length)] : al.reduce((m, q) => (q.hp < m.hp ? q : m));
  s.hp -= dmg;
  if (s.hp > 0) return;
  s.dead = true; t.rec.lost++; t.morale -= RULES.moraleSuit * (t.auraOn ? 0.5 : 1);
  fx(G, { k: 'boom', x: s.x, y: s.y, r: 7, ttl: 0.6 });
  credit(G, a, t, t.rank);
  if (al.length > 1) return;
  msg(G, `${sideName(G, t.side)} ${t.name} squad was wiped out`);
  if (t.elite) {
    t.eliteKia = !(G.rng.next() < curve(RULES.ejectBase + 4 - (4 + Math.min(4, dmg / 25))));
    credit(G, a, t, 4); moraleAll(G, t.side, -RULES.moraleElite);
    msg(G, `${sideName(G, t.side)} commander is down${t.eliteKia ? '' : ' — ejected'}`);
  }
}
function splash(G: Battle, a: Unit, x: WInst, t: Unit, px: number, py: number, dmg: number) {
  const b = x.w.blast!; fx(G, { k: 'boom', x: px, y: py, r: b, ttl: 0.5 });
  if (t.type === 'sq') for (let i = 0, n = Math.floor(b / 5); i < n; i++) applyDamage(G, t, Math.max(dmg * 0.05, dmg * 0.5 - t.arm), a, x.w, true);
  for (const e of G.U) {
    if (e === t || e.side === a.side || !targetable(e) || hyp(e.x - px, e.y - py) > b + e.rad) continue;
    applyDamage(G, e, Math.max(dmg * 0.05, dmg * 0.5 - e.arm), a, x.w, true);
    if (a.abOn && a.ability === 'siege' && a.abLvl >= 2) e.slowT = 3;
  }
}
/** One shot (or swing) from a at t. Returns true on a hit. */
export function shoot(G: Battle, a: Unit, x: WInst, t: Unit, opt: { weak?: boolean; bonus?: number } = {}): boolean {
  const w = x.w, p = curve(attScore(G, a, x, t) + (opt.bonus || 0) - defScore(G, t, a, w));
  t.underT = 0; if (t.type === 'ship') t.att.set(a.id, G.t);
  if (t.type === 'hero') t.rec.shotAt++;
  const hit = G.rng.next() < p, base = w.dmg * x.dmg * (a.abOn && a.ability === 'siege' ? 1.5 : 1);
  if (G.fx && (w.rof <= 3 || G.rng.next() < 0.3)) {
    const j = hit ? 0 : 10;
    fx(G, { k: w.melee ? 'slash' : 'shot', x: a.x, y: a.y, x2: t.x + (G.rng.next() - 0.5) * j * 2, y2: t.y + (G.rng.next() - 0.5) * j * 2, ttl: w.melee ? 0.25 : 0.16, col: w.col });
  }
  if (!hit) {
    if (t.type === 'hero') {
      t.focus = Math.max(0, t.focus - RULES.dodgeCost / Math.max(1, w.rof)); t.rec.dodged++;
      // Tailor-made blade: a dodged melee swing is answered with a counter-strike.
      const m = t.wp.find(q => q.w.melee);
      if (w.melee && m && (t.tri.melee || 0) >= 2 && t.counterT <= 0 && t.state === 'idle') { t.counterT = 1.5; shoot(G, t, m, a, { bonus: 2 }); }
    }
    if (w.blast) { applyDamage(G, t, Math.max(base * 0.05, base * (t.type === 'hero' ? 0.25 : 0.5) - t.arm), a, w, true); splash(G, a, x, t, t.x + G.rng.range(-8, 8), t.y + G.rng.range(-8, 8), base); }
    return false;
  }
  const unit = t.type === 'sq' || t.type === 'hero', fl = unit ? flankOf(a, t) : 0;
  let mult = t.type === 'sq' ? RULES.flank[fl] : 1, arm = t.arm - (w.ap || 0); // flanking bonus is a squad-layer rule
  if (t.boss === 'ma' && (w.id === 'rifle' || w.id === 'saber' || w.id === 'spr')) { mult *= FINAL.ma.ifield; if (G.rng.chance(0.25)) fx(G, { k: 'txt', x: t.x, y: t.y, s: 'I-FIELD', ttl: 0.8, col: '#67e8f9' }); }
  if (t.type === 'sq' && fl > 0) { t.flankT = 1; t.flankL = Math.max(t.flankL, fl); }
  if (t.shield && fl === 0) arm += 3;
  if (t.abOn && t.ability === 'siege') arm += 4;
  let weak = false;
  if (a.type === 'hero' && unit) {
    a.shots++;
    const sig = w.method === 'rifle' && (a.tri.rifle || 0) >= 2 && a.shots % 4 === 0;
    const wa = (w.melee ? a.st.me : a.st.sh) + w.prec + x.prec + (!w.melee && a.traits.includes('Marksman') ? 1 : 0);
    if (opt.weak || sig || G.rng.next() < curve(wa - (t.tier * 2 + t.st.re / 2))) {
      weak = true;
      const r = G.rng.next(); let lab: string;
      if (r < 0.15 && a.rank >= 4 && !opt.weak) { mult *= 2; lab = 'GENERATOR'; if (G.rng.chance(0.4)) t.stunT = 2; }
      else if (r < 0.5) { mult *= 1.5; arm /= 2; lab = 'JOINT'; t.slowT = 6; }
      else if (r < 0.75) { mult *= 1.3; lab = 'HEAD'; t.headT = 10; }
      else { mult *= 1.5; lab = 'THRUSTER'; t.backT = 10; }
      fx(G, { k: 'txt', x: t.x, y: t.y, s: lab, ttl: 1, col: '#fde047' });
    }
  }
  const dmg = Math.max(base * RULES.minDmg, base * mult - Math.max(0, arm));
  a.rec.dmg[w.method] += dmg; a.rec.total += dmg; a.rec.hits++; if (fl > 0) a.rec.flank += dmg; if (weak) a.rec.weak++;
  applyDamage(G, t, dmg, a, w, false);
  if (w.blast) splash(G, a, x, t, t.x, t.y, base);
  return true;
}

/* ---------- firing ---------- */
export function inRange(G: Battle, a: Unit, x: WInst, t: Unit, ed: number): boolean {
  const w = x.w;
  if (w.melee) return ed <= w.rng;
  let r = w.rng;
  if (onHill(G.terr, a.x, a.y) && !onHill(G.terr, t.x, t.y)) r *= 1.2;
  if (a.abT > 0 && a.ability === 'overwatch') r *= 1.5;
  return ed <= r && ed >= (w.min || 0) && (!!w.indirect || !losBlocked(G.terr, a.x, a.y, t.x, t.y));
}
const canHit = (G: Battle, a: Unit, t: Unit) => { const ed = effD(a, t); return a.wp.some(x => x.ammo > 0 && inRange(G, a, x, t, ed)); };
function pickTarget(G: Battle, a: Unit): Unit | null {
  const ok = (t: Unit | null): t is Unit => !!t && targetable(t) && t.vis[a.side] && t.side !== a.side && !duelBlocked(G, a, t) && canHit(G, a, t);
  if (ok(a.target)) return (a.fireT = a.target);
  if (ok(a.fireT)) return a.fireT;
  if (a.scanT > G.t) return null;
  a.scanT = G.t + 0.3;
  let best: Unit | null = null, bs = 1e9;
  for (const e of G.U) {
    if (e.side === a.side || !targetable(e) || !e.vis[a.side] || (e.type === 'turret' && !e.awake) || duelBlocked(G, a, e) || !canHit(G, a, e)) continue;
    let s = effD(a, e);
    if (a.type === 'hero' && e.type === 'hero') s -= a.grudge.includes(e.ref) ? 400 : 50;
    if (e.type === 'ship') s += 30;
    if (s < bs) { bs = s; best = e; }
  }
  return (a.fireT = best);
}
function engagedBy(G: Battle, a: Unit): boolean {
  for (const e of G.U) if (e.side !== a.side && active(e) && (e.type === 'sq' || e.type === 'hero') && effD(a, e) <= 6 && e.wp.some(x => x.w.melee)) return true;
  return false;
}
function fire(G: Battle, a: Unit) {
  if (!targetable(a) || a.routing || a.stunT > 0 || (a.type === 'turret' && !a.awake) || (a.abOn && a.ability === 'transform')) return;
  const unit = a.type === 'sq' || a.type === 'hero';
  if (unit) a.engaged = engagedBy(G, a);
  if (a.type === 'ship') { shipGuns(G, a); return; }
  const t = pickTarget(G, a); if (!t) return;
  const ed = effD(a, t), melee = a.wp.some(x => x.w.melee && ed <= x.w.rng), n = a.type === 'sq' ? nAlive(a) : 1;
  for (const x of a.wp) {
    const w = x.w;
    if (melee ? !w.melee : w.melee || !inRange(G, a, x, t, ed)) continue;
    if ((w.still && a.moving) || x.ammo <= 0) continue;
    x.carry += n * w.rof * (a.hot ? 0.5 : 1) * DT;
    let k = 0;
    while (x.carry >= 1 && k < 25 && x.ammo > 0) {
      x.carry--; k++; x.ammo--;
      for (let i = 0, m = w.salvo || 1; i < m && targetable(t); i++) shoot(G, a, x, t);
      a.heat += w.heat / n;
      if (!targetable(t)) break;
    }
    if (k) a.firedT = 5;
  }
  if (!a.moving && unit) { const dx = t.x - a.x, dy = t.y - a.y, d = hyp(dx, dy) || 1; a.tfx = dx / d; a.tfy = dy / d; }
}
function shipGuns(G: Battle, s: Unit) {
  let near: Unit | null = null, nd = 1e9, far: Unit | null = null;
  for (const e of G.U) {
    if (e.side === s.side || !targetable(e) || !e.vis[s.side] || e.type === 'ship') continue;
    const d = effD(s, e);
    if (d <= SHIP.aa.rng && d < nd) { nd = d; near = e; }
    if (!far && e.type === 'sq' && d >= SHIP.cannon.min! && d <= SHIP.cannon.rng) far = e;
  }
  const aa = s.wp[0], can = s.wp[1];
  if (near) { aa.carry += 4 * SHIP.aa.rof * DT; let k = 0; while (aa.carry >= 1 && k < 30 && targetable(near)) { aa.carry--; k++; shoot(G, s, aa, near); } }
  s.canT -= DT;
  if (s.canT <= 0 && far) { shoot(G, s, can, far); if (targetable(far)) shoot(G, s, can, far); s.canT = 6; }
}

/* ---------- movement ---------- */
export function goTo(u: Unit, x: number, y: number) { u.tx = clamp(x, 8, W - 8); u.ty = clamp(y, 8, H - 8); }
function turn(u: Unit, x: number, y: number) { const k = Math.min(1, DT * 4); u.fx += (x - u.fx) * k; u.fy += (y - u.fy) * k; const l = hyp(u.fx, u.fy) || 1; u.fx /= l; u.fy /= l; }
function layout(s: Unit) {
  const al = s.suits.filter(q => !q.dead), n = al.length, px = -s.fy, py = s.fx, k = Math.min(1, DT * 5);
  al.forEach((q, i) => { const o = (i - (n - 1) / 2) * 7; q.x += (s.x + px * o - q.x) * k; q.y += (s.y + py * o - q.y) * k; });
}
function move(G: Battle, u: Unit) {
  if ((u.type !== 'sq' && u.type !== 'hero') || !targetable(u)) return;
  if (u.stunT > 0 || u.chargeT > 0 || (u.abOn && u.ability === 'siege')) { u.moving = false; if (u.type === 'sq') layout(u); return; }
  let tx = u.tx, ty = u.ty, sp = u.speed, boost = false;
  if (u.routing) { tx = u.side ? W + 60 : -60; ty = u.y; sp *= 1.1; }
  if (u.type === 'hero') {
    const home = u.state === 'returning' ? ship(G, u.side) : null;
    if (home) { tx = home.x; ty = home.y; sp *= 1.25; u.burnT -= DT; } else if (u.chase) { tx = u.chase.t.x; ty = u.chase.t.y; }
    if ((hyp(tx - u.x, ty - u.y) > 40 || home || u.chase) && !u.hot) { sp = u.boost * (home ? (u.burnT > 0 ? 1.7 : 1.25) : 1); boost = true; }
    if (u.abOn && u.ability === 'transform') { sp = u.boost * 2; boost = false; }
  }
  if (u.slowT > 0 || u.backT > 0) sp *= 0.7;
  if (u.hot) sp *= 0.5;
  if (inWater(G.terr, u.x, u.y)) sp *= 0.5; else if (inForest(G.terr, u.x, u.y)) sp *= 0.8;
  const m = u.rad * 0.6 + 2;
  u.moving = hyp(tx - u.x, ty - u.y) > 1.5;
  if (u.moving && !u.routing && G.terr.blds.length) {
    // Steer round buildings: re-plan a few times a second, or when the goal moves or the corner is reached.
    if (G.t >= u.wT || hyp(u.wgx - tx, u.wgy - ty) > 12 || hyp(u.wx - u.x, u.wy - u.y) < 2.5) { [u.wx, u.wy] = waypoint(G.terr, u.x, u.y, tx, ty, m + 3); u.wgx = tx; u.wgy = ty; u.wT = G.t + 0.4; }
    tx = u.wx; ty = u.wy;
  }
  const dx = tx - u.x, dy = ty - u.y, d = hyp(dx, dy);
  if (u.moving && d > 0.01) {
    const st = Math.min(d, sp * DT); let nx = u.x + (dx / d) * st, ny = u.y + (dy / d) * st;
    if (inBld(G.terr, nx, ny, m)) { if (!inBld(G.terr, nx, u.y, m)) ny = u.y; else if (!inBld(G.terr, u.x, ny, m)) nx = u.x; else { nx = u.x; ny = u.y + (u.y < H / 2 ? -st : st); } }
    u.x = nx; u.y = ny; turn(u, dx / d, dy / d);
    if (boost) u.heat += RULES.boostHeat * DT;
  } else turn(u, u.tfx, u.tfy);
  if (!u.routing) { u.x = clamp(u.x, 5, W - 5); u.y = clamp(u.y, 5, H - 5); }
  else if (u.x < -10 || u.x > W + 10) { u.gone = true; msg(G, `${sideName(G, u.side)} ${u.name} squad fled the field`); }
  if (u.type === 'sq') layout(u);
}
function separate(G: Battle) {
  const L = G.U.filter(u => (u.type === 'sq' || u.type === 'hero') && targetable(u));
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j], md = a.rad + b.rad + (a.side === b.side ? 6 : 2), dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy);
    if (d < md && d > 0.01) { const p = ((md - d) / 2) * 0.3, ux = dx / d, uy = dy / d; a.x -= ux * p; a.y -= uy * p; b.x += ux * p; b.y += uy * p; }
  }
}

/* ---------- the mothership: landing, resting, launching ---------- */
function dock(G: Battle, u: Unit, rest: number) { u.state = 'docked'; u.dockT = rest; u.emergency = false; u.waitT = 0; u.target = u.fireT = null; u.order = null; u.chase = null; u.abOn = false; }
export function launch(G: Battle, u: Unit) {
  const s = ship(G, u.side); if (u.state !== 'docked' || u.dead) return;
  u.state = 'idle'; u.held = false; u.dockT = 0;
  if (s) { u.x = s.x + (u.side ? -38 : 38); u.y = s.y + G.rng.range(-10, 10); }
  goTo(u, u.x + (u.side ? -40 : 40), u.y); u.ax = u.tx; u.ay = u.ty;
  if (G.phase === 'fight') msg(G, `${u.name} launched`);
}
function emergencyLand(G: Battle, u: Unit, s: Unit) {
  const unk = u.traits.includes('Unkillable') ? 2 : 0, dmgLvl = Math.round((1 - u.hp / u.max) * 5);
  const p = curve(u.st.pi + u.focus / 20 + unk - dmgLvl - (heavyFire(G, s) ? 3 : 0)), r = G.rng.next();
  if (r < p) { dock(G, u, SHIP.rest); msg(G, `${u.name} made a clean emergency landing`); }
  else if (r < p + 0.25) { u.hp = Math.max(1, u.hp - u.max * G.rng.range(0.1, 0.2)); dock(G, u, SHIP.hardRest); G.blocks[u.side].push(G.t + SHIP.slotBlock); msg(G, `${u.name} landed hard — suit damaged, longer rest`); }
  else { u.dead = true; u.crashed = true; u.chase = null; u.injured = !(G.rng.next() < curve(RULES.ejectBase + u.rank + unk - RULES.crashDef)); msg(G, `${u.name} crashed on the deck — suit out of the battle${u.injured ? ', pilot hurt' : ''}`); }
}
/** Hero breaks off and flies straight back to the ship. Enemy aces that were fighting it decide whether to chase. */
export function beginReturn(G: Battle, u: Unit, emergency = false) {
  if (u.type !== 'hero' || u.dead || u.state === 'docked' || !ship(G, u.side)) return;
  const was = u.state; u.emergency = emergency;
  if (was === 'returning') return;
  u.state = 'returning'; u.order = null; u.target = null; u.chase = null; u.abOn = false; u.waitT = 0; u.burnT = 3; // break-away burn
  msg(G, `${u.name} is returning to the ship`);
  let driver: Unit | null = null, last = 0;
  for (const h of G.U) {
    if (h.side === u.side || h.type !== 'hero' || !targetable(h) || h.state !== 'idle') continue;
    const at = u.lastHit.get(h.id) ?? -99, fought = G.t - at < 8;
    if (fought && at > last) { last = at; driver = h; }
    if (!fought && h.target !== u) continue;
    if (h.chase) continue;
    const j = chaseScore(G, h, u);
    if (h.grudge.includes(u.ref)) startChase(G, h, u);
    else if (h.fear.includes(u.ref) || h.pursuit === 'never') continue;
    else if (h.pursuit === 'always') startChase(G, h, u);
    else if (h.pursuit === 'ask' && h.side === 0 && !h.ai) G.prompts.push({ hero: h, target: u, chase: j.chase, reason: j.reason, t: G.t });
    else if (j.chase) startChase(G, h, u);
  }
  if (driver && u.hp < u.max * 0.6) duel(G, driver, u, u.lastM, 'drove');
}
export function startChase(G: Battle, h: Unit, t: Unit) { h.chase = { t, minD: d2(h, t), minT: G.t }; h.target = t; h.order = null; msg(G, `${h.name} is chasing ${t.name}`); }
function offerLeaderDuel(G: Battle, leader: Unit) {
  const aces = G.U.filter(u => u.side === 0 && u.type === 'hero' && targetable(u));
  if (!aces.length) return;
  const pick = aces.sort((a, b) => (leader.grudge.includes(b.ref) ? 1 : 0) - (leader.grudge.includes(a.ref) ? 1 : 0) || b.rank - a.rank)[0];
  if (!pick.ai) G.prompts.push({ hero: pick, target: leader, chase: pick.hp > pick.max * 0.45, reason: `${leader.name} challenges ${pick.name} to an ace duel!`, t: G.t, kind: 'duel' });
  else if (pick.hp > pick.max * 0.45) startDuel(G, pick, leader);
  else leader.grudge.push(pick.ref);
}
function startDuel(G: Battle, a: Unit, b: Unit) {
  if (!targetable(a) || !targetable(b)) return;
  a.focus = a.maxF; b.focus = b.maxF;
  a.state = 'idle'; b.state = 'idle'; a.chase = null; b.chase = null;
  a.target = b; b.target = a;
  G.duel = { a: a.id, b: b.id, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, r: FINAL.duel.rad, t: FINAL.duel.dur };
  msg(G, `ACE DUEL: ${a.name} vs ${b.name}!`);
}
export function resolvePrompt(G: Battle, p: Prompt, choice: 'pursue' | 'let' | 'auto') {
  const i = G.prompts.indexOf(p); if (i < 0) return; G.prompts.splice(i, 1);
  if (p.kind === 'duel') {
    if (!targetable(p.hero) || !targetable(p.target)) return;
    if (choice === 'pursue' || (choice === 'auto' && p.chase)) startDuel(G, p.hero, p.target);
    else { p.target.grudge.push(p.hero.ref); msg(G, `${p.hero.name} refused ${p.target.name}'s challenge`); }
    return;
  }
  if (!targetable(p.hero) || !targetable(p.target)) return;
  if (choice === 'pursue' || (choice === 'auto' && p.chase)) startChase(G, p.hero, p.target);
}
function heroTick(G: Battle, h: Unit) {
  if (h.dead) return;
  const s = ship(G, h.side);
  if (h.state === 'docked') {
    h.focus = Math.min(h.maxF, h.focus + (h.maxF / SHIP.rest) * DT); h.hp = Math.min(h.max, h.hp + ((h.max * SHIP.restHeal) / SHIP.rest) * DT); h.heat = 0; h.hot = false;
    for (const x of h.wp) x.ammo = x.max;
    if (!s) { h.dead = true; h.kia = false; h.ejected = true; return; } // ship lost with the pilot aboard: escapes in a pod
    if (!h.held && (h.dockT -= DT) <= 0) launch(G, h);
    return;
  }
  let rate = h.underT < 2 ? RULES.focusFire : RULES.focusIdle + (h.st.en - 5) * 0.5;
  if (h.auraOn) rate += RULES.focusAura;
  for (const o of G.U) if (o.side === h.side && o.type === 'sq' && o.repair && active(o) && d2(o, h) < 40) { rate += 1; h.hp = Math.min(h.max, h.hp + o.repair * DT); break; }
  h.focus = Math.min(h.maxF, h.focus + rate * DT);
  if (h.repair) h.hp = Math.min(h.max, h.hp + h.repair * DT);
  if (h.abCd > 0) h.abCd -= DT; if (h.abT > 0) h.abT -= DT; if (h.counterT > 0) h.counterT -= DT;
  if (h.boss === 'ma') maTick(G, h);
  if (h.state === 'returning') {
    if (!s) { h.state = 'idle'; return; }
    if (d2(h, s) < s.rad + 10) {
      if (h.emergency) emergencyLand(G, h, s);
      else if (!heavyFire(G, s) && slotsFree(G, h.side) > 0) { dock(G, h, SHIP.rest); msg(G, `${h.name} landed — resting ${SHIP.rest} s`); }
      else if ((h.waitT += DT) > 4 && h.ai && (h.hp < h.max * 0.25 || h.waitT > 12)) h.emergency = true;
    }
  }
  const c = h.chase;
  if (c) {
    const d = d2(h, c.t), es = ship(G, c.t.side);
    if (d < c.minD - 5) { c.minD = d; c.minT = G.t; }
    const bold = h.aggr === 2 || h.grudge.includes(c.t.ref);
    if (!targetable(c.t) || c.t.state !== 'returning' && d > 80 || h.focus < h.maxF * RULES.chaseFocus || G.t - c.minT > RULES.chaseGiveUp || (!bold && es && effD(h, es) < SHIP.aa.rng + 10)) {
      h.chase = null; h.target = null; h.tx = h.x; h.ty = h.y; msg(G, `${h.name} broke off the chase`);
    }
  }
}
function maTick(G: Battle, h: Unit) {
  if (h.state !== 'idle') return;
  if (h.chargeT > 0) {
    h.chargeT -= DT;
    if (h.chargeT <= 0) {
      h.chargeT = 0; h.abCd = FINAL.ma.beamCd;
      const len = 220, x2 = h.x + h.fx * len, y2 = h.y + h.fy * len, mega = h.wp[0];
      fx(G, { k: 'trail', x: h.x, y: h.y, x2, y2, ttl: 0.7, col: '#67e8f9' });
      for (const e of G.U) {
        if (e.side === h.side || !targetable(e) || duelBlocked(G, h, e)) continue;
        const dx = e.x - h.x, dy = e.y - h.y, proj = dx * h.fx + dy * h.fy;
        if (proj < 0 || proj > len) continue;
        const perp = Math.abs(dx * -h.fy + dy * h.fx);
        if (perp <= FINAL.ma.beamHalfW + e.rad) {
          applyDamage(G, e, Math.max(10, FINAL.ma.mega.dmg - e.arm), h, mega.w, false);
          fx(G, { k: 'boom', x: e.x, y: e.y, r: 10, ttl: 0.5 });
        }
      }
    }
    return;
  }
  if (h.abCd <= 0) {
    let near: Unit | null = null, bd = 200;
    for (const e of visEnemies(G, h.side)) { const d = d2(h, e); if (d < bd) { bd = d; near = e; } }
    if (near) {
      const dx = near.x - h.x, dy = near.y - h.y, d = hyp(dx, dy) || 1;
      h.fx = h.tfx = dx / d; h.fy = h.tfy = dy / d; h.tx = h.x; h.ty = h.y;
      h.chargeT = FINAL.ma.beamCharge;
      msg(G, `${h.name} is charging Mega Particle Cannon!`);
    }
  }
}

/* ---------- hero abilities ---------- */
export function useAbility(G: Battle, h: Unit): boolean {
  if (!h.ability || h.abCd > 0 || h.state !== 'idle' || !targetable(h) || h.stunT > 0) return false;
  const en = visEnemies(G, h.side).filter(e => e.type !== 'ship');
  if (h.ability === 'dash') {
    const m = h.wp.find(x => x.w.melee); if (!m) return false;
    const pick = (from: Unit, r: number, not?: Unit) => en.filter(e => e !== not && targetable(e) && effD(from, e) <= r).sort((a, b) => (a === h.target ? -1 : b === h.target ? 1 : d2(from, a) - d2(from, b)))[0];
    const hit = (t: Unit) => { fx(G, { k: 'trail', x: h.x, y: h.y, x2: t.x, y2: t.y, ttl: 0.4, col: h.col }); const dx = h.x - t.x, dy = h.y - t.y, d = hyp(dx, dy) || 1; h.x = t.x + (dx / d) * (t.rad + 4); h.y = t.y + (dy / d) * (t.rad + 4); h.tx = h.x; h.ty = h.y; shoot(G, h, m, t, { bonus: 3 }); };
    const t = pick(h, 40); if (!t) return false;
    hit(t); const t2 = h.abLvl >= 2 ? pick(h, 25, t) : undefined; if (t2) hit(t2);
    h.target = targetable(t) ? t : null; h.heat += 25;
  } else if (h.ability === 'burst') {
    const g = h.wp.find(x => !x.w.melee && x.ammo > 0); if (!g) return false;
    const ts = en.filter(e => effD(h, e) <= g.w.rng * 1.2 && !losBlocked(G.terr, h.x, h.y, e.x, e.y)).sort((a, b) => d2(h, a) - d2(h, b)).slice(0, h.abLvl >= 2 ? 8 : 5);
    if (!ts.length) return false;
    for (const t of ts) { g.ammo = Math.max(0, g.ammo - 1); shoot(G, h, g, t, { weak: true, bonus: 1 }); }
    h.heat += 30;
  } else if (h.ability === 'overwatch') { h.abT = 12; }
  else { h.abOn = !h.abOn; if (!h.abOn && h.ability === 'transform' && h.abLvl < 2) h.stunT = 1; if (h.abOn) h.chase = null; }
  h.abCd = ABILITY_CD[h.ability]; h.firedT = 5;
  fx(G, { k: 'txt', x: h.x, y: h.y, s: h.ability.toUpperCase(), ttl: 1.2, col: '#93c5fd' });
  return true;
}

/* ---------- per-tick upkeep: morale, heat, supply, repairs, scrap ---------- */
function upkeep(G: Battle, u: Unit) {
  if (u.type === 'ship') return;
  u.underT += DT;
  for (const k of ['firedT', 'headT', 'backT', 'slowT', 'stunT'] as const) if (u[k] > 0) u[k] -= DT;
  if (u.type === 'turret') { if (!u.awake && alive(u)) u.awake = G.U.some(o => o.side === 0 && targetable(o) && d2(o, u) < 90); return; }
  if (u.type === 'hero') heroTick(G, u);
  if (!targetable(u)) return;
  u.heat = Math.max(0, u.heat - (inWater(G.terr, u.x, u.y) ? RULES.coolWater : RULES.cool) * DT);
  if (!u.hot && u.heat >= RULES.hotAt) { u.hot = true; fx(G, { k: 'txt', x: u.x, y: u.y, s: 'OVERHEAT', ttl: 1.2, col: '#fb923c' }); } else if (u.hot && u.heat <= RULES.coolTo) u.hot = false;
  const s = ship(G, u.side);
  if (s && d2(u, s) < SHIP.resupply) {
    for (const x of u.wp) if (x.ammo < x.max) x.ammo = Math.min(x.max, x.ammo + x.max * 0.1 * DT);
    if (u.load.length) { G.banked.push(...u.load); msg(G, `${u.name} unloaded ${u.load.length} salvage`); u.load = []; }
  }
  // Scrap: stand next to a pile to collect it.
  if (u.side === 0 && !u.routing && !u.moving && u.load.length < u.cap) {
    for (const p of G.piles) {
      if (p.taken || d2(u, p) > RULES.collectR + u.rad) continue;
      p.prog += (DT * (u.repair && u.type === 'sq' ? 2 : 1)) / (u.type === 'hero' ? RULES.collectHero : RULES.collectSq);
      if (p.prog >= 1) { p.taken = true; u.load.push(p.loot); if (u.pile === p) u.pile = null; fx(G, { k: 'txt', x: p.x, y: p.y, s: p.loot.k === 'junk' ? 'scrap' : 'FOUND SOMETHING', ttl: 1.5, col: p.loot.k === 'junk' ? '#d1d5db' : '#fde047' }); }
      break;
    }
  }
  if (u.type !== 'sq') return;
  if (u.repair && !u.routing) for (const o of G.U) {
    if (o === u || o.side !== u.side || o.type !== 'sq' || !active(o) || d2(u, o) > 40) continue;
    let q: SuitRT | null = null; for (const x of o.suits) if (!x.dead && x.hp < x.max && (!q || x.hp < q.hp)) q = x;
    if (q) q.hp = Math.min(q.max, q.hp + u.repair * DT);
  }
  const k = u.auraOn ? 0.5 : 1;
  if (u.flankT > 0) { u.morale -= u.flankL * DT * k; if ((u.flankT -= DT) <= 0) u.flankL = 0; }
  for (const e of G.U) if (e.type === 'hero' && e.side !== u.side && targetable(e) && d2(u, e) < 50) { u.morale -= RULES.moraleAce * DT * k; break; }
  if (u.underT > 5 && !u.routing) u.morale = Math.min(100, u.morale + RULES.moraleRegen * DT);
  if (!u.routing && u.morale <= 0) { u.routing = true; u.routs++; u.order = null; u.target = null; u.rallyT = 0; msg(G, `${sideName(G, u.side)} ${u.name} squad is routing!`); }
  if (u.routing) {
    let near = false; for (const e of G.U) if (e.side !== u.side && targetable(e) && e.type !== 'ship' && d2(u, e) < RULES.rallyDist) { near = true; break; }
    u.rallyT = near ? 0 : u.rallyT + DT;
    if (u.rallyT >= RULES.rallyT) { u.routing = false; u.morale = Math.max(10, RULES.rallyTo - 10 * (u.routs - 1)); u.tx = u.ax = u.x; u.ty = u.ay = u.y; msg(G, `${sideName(G, u.side)} ${u.name} squad rallied`); }
  }
  u.morale = Math.max(0, u.morale);
}
function objectives(G: Battle) {
  for (const c of G.cps) {
    const n = [0, 0];
    for (const u of G.U) if ((u.type === 'sq' || u.type === 'hero') && active(u) && d2(u, c) < RULES.capR + u.rad) n[u.side] += u.type === 'sq' ? 1 : 0.3;
    if (n[0] > 0 !== n[1] > 0) {
      const s = n[0] > 0 ? 0 : 1, dir = s === 0 ? 1 : -1;
      c.prog = clamp(c.prog + (dir * Math.min(3, n[s]) * DT) / RULES.capT * 3, -1, 1); // one squad: capT/3 seconds from neutral
      if (c.prog >= 1 && c.owner !== 0) { c.owner = 0; msg(G, 'You captured a point'); } else if (c.prog <= -1 && c.owner !== 1) { c.owner = 1; msg(G, 'The enemy captured a point'); }
    }
    if (c.owner !== -1) G.score[c.owner] += DT;
  }
  for (const p of G.piles) if (!p.taken && !p.glint && p.loot.k !== 'junk') p.glint = G.U.some(u => u.side === 0 && targetable(u) && d2(u, p) < 60);
}
function events(G: Battle) {
  while (G.events.length && G.events[0].t <= G.t) {
    const e = G.events.shift()!; placeArmy(G, 1, e.army, true); msg(G, e.msg);
    for (const u of G.U) if (u.side === 1 && u.type !== 'turret' && u.x > W - 70) { u.ax = u.tx = u.x; u.ay = u.ty = u.y; }
  }
}
const hasForce = (G: Battle, s: Side) => G.U.some(u => u.side === s && (u.type === 'hero' ? !u.dead : u.type === 'sq' && alive(u) && !u.routing));
function end(G: Battle, outcome: BattleResult['outcome'], why: string) { if (!G.over) G.over = { outcome, why }; }
function checkEnd(G: Battle) {
  const s0 = G.U.find(u => u.type === 'ship' && u.side === 0), s1 = G.U.find(u => u.type === 'ship' && u.side === 1);
  if (s0 && s0.hp <= 0) return end(G, 'lose', 'your mothership was destroyed');
  if (!hasForce(G, 0)) return end(G, 'lose', 'all your units were destroyed or routed');
  if (G.type === 'scrap') { if (G.t >= G.limit) end(G, 'win', 'collection time is up'); return; }
  if (s1 && s1.hp <= 0) return end(G, 'win', 'the enemy mothership was destroyed');
  if (!hasForce(G, 1) && !G.events.length) return end(G, 'win', 'all enemy units were destroyed or routed');
  if (G.type === 'hold' && G.t >= G.holdT) return end(G, 'win', 'you held the line');
  if (G.cps.length) for (const s of [0, 1] as Side[]) if (G.score[s] >= RULES.capTarget) return end(G, s === 0 ? 'win' : 'lose', s === 0 ? 'you held the objectives' : 'the enemy held the objectives');
  if (G.t >= G.limit) { if (G.cps.length && G.score[0] !== G.score[1]) end(G, G.score[0] > G.score[1] ? 'win' : 'lose', 'time ran out'); else end(G, 'draw', 'time ran out — both sides pulled back'); }
}
/** Player pulls the whole army out: the mission fails but the retreat fee is paid. */
export function retreat(G: Battle) { end(G, G.type === 'scrap' ? 'win' : 'retreat', G.type === 'scrap' ? 'you called the collection off' : 'you ordered a retreat'); }

function swTick(G: Battle) {
  const sw = G.sw; if (!sw || !sw.active) return;
  const core = G.byId.get(sw.coreId);
  if (!core || core.dead || core.hp <= 0) { sw.active = false; return; }
  sw.t += DT;
  if (sw.t >= FINAL.sw.interval - FINAL.sw.warn && sw.laneY < 0) {
    const s0 = ship(G, 0);
    if (sw.shots + 1 >= FINAL.sw.killShot) {
      sw.laneY = s0 ? s0.y : H / 2;
      msg(G, `WARNING: ${FINAL.sw.name} locking onto your mothership!`);
    } else {
      const p = G.U.filter(u => u.side === 0 && targetable(u) && u.type !== 'ship');
      const avg = p.length ? p.reduce((s, u) => s + u.y, 0) / p.length : H / 2;
      sw.laneY = clamp(avg, 60, H - 60);
      msg(G, `WARNING: ${FINAL.sw.name} firing lane detected!`);
    }
  }
  if (sw.t >= FINAL.sw.interval) {
    sw.shots++; sw.t = 0; const y = sw.laneY; sw.laneY = -1;
    fx(G, { k: 'trail', x: core.x, y, x2: 0, y2: y, ttl: 1.2, col: '#f87171' });
    if (sw.shots >= FINAL.sw.killShot) {
      const s0 = ship(G, 0);
      if (s0) { s0.hp = 0; s0.dead = true; fx(G, { k: 'boom', x: s0.x, y: s0.y, r: 48, ttl: 1.2 }); }
      end(G, 'lose', `${FINAL.sw.name} destroyed your mothership`);
      return;
    }
    for (const u of G.U) {
      if (!targetable(u) || u.type === 'ship' || u.type === 'core') continue;
      if (Math.abs(u.y - y) <= FINAL.sw.halfW + u.rad) {
        if (u.type === 'sq') { for (const q of u.suits) q.hp = 0, q.dead = true; u.gone = true; fx(G, { k: 'boom', x: u.x, y: u.y, r: 14, ttl: 0.7 }); }
        else applyDamage(G, u, FINAL.sw.heroDmg, core, SHIP.cannon, false);
      }
    }
    msg(G, `${FINAL.sw.name} fired! (${sw.shots}/${FINAL.sw.killShot})`);
  }
}
function duelTick(G: Battle) {
  const d = G.duel; if (!d) return;
  d.t -= DT;
  const a = G.byId.get(d.a), b = G.byId.get(d.b);
  if (!a || !b || !targetable(a) || !targetable(b) || d.t <= 0) {
    if (a && !targetable(a)) { moraleAll(G, 0, FINAL.duel.loseMorale); msg(G, `${a.name} fell in the duel!`); }
    else if (b && !targetable(b)) { moraleAll(G, 1, FINAL.duel.winMorale); msg(G, `${b.name} fell in the duel! Enemy morale shattered!`); }
    else msg(G, 'The ace duel ended in a stalemate');
    G.duel = undefined;
  }
}

export function step(G: Battle) {
  if (G.phase !== 'fight' || G.over) return;
  G.t += DT;
  events(G);
  swTick(G);
  duelTick(G);
  if ((G.visT -= DT) <= 0) { updVis(G); G.visT = 0.25; }
  if ((G.cmdT -= DT) <= 0) { G.cmdT = 4; for (const s of [0, 1] as Side[]) if (G.cmdAI[s]) commander(G, s); }
  for (const u of G.U) { if (u.type !== 'sq' && u.type !== 'hero') continue; if ((u.aiT -= DT) <= 0) { u.aiT = 0.5; if (u.ai) think(G, u); else manual(G, u); } }
  for (const u of G.U) move(G, u);
  separate(G);
  for (const u of G.U) fire(G, u);
  for (const u of G.U) upkeep(G, u);
  objectives(G);
  for (const p of [...G.prompts]) if (G.t - p.t > RULES.promptT) resolvePrompt(G, p, 'auto');
  for (let i = G.FX.length - 1; i >= 0; i--) if ((G.FX[i].ttl -= DT) <= 0) G.FX.splice(i, 1);
  checkEnd(G);
}

/* ---------- player orders ---------- */
const mine = (G: Battle, l: Unit[]) => l.filter(u => u.side === 0 && active(u) && (u.type === 'sq' || u.type === 'hero'));
function freed(u: Unit) { u.order = null; u.target = null; u.chase = null; u.resup = false; if (u.state === 'returning') { u.state = 'idle'; u.emergency = false; } if (u.abOn && u.ability === 'siege') u.abOn = false; }
export function orderMove(G: Battle, l: Unit[], x: number, y: number) {
  const L = mine(G, l); if (!L.length) return;
  let cx = 0, cy = 0; for (const u of L) { cx += u.x; cy += u.y; } cx /= L.length; cy /= L.length;
  const dx = x - cx, dy = y - cy, d = hyp(dx, dy);
  for (const u of L) { let ox = u.x - cx, oy = u.y - cy; const ol = hyp(ox, oy); if (ol > 90) { ox *= 90 / ol; oy *= 90 / ol; } freed(u); goTo(u, x + ox, y + oy); u.ax = u.tx; u.ay = u.ty; if (d > 5) { u.tfx = dx / d; u.tfy = dy / d; } }
  fx(G, { k: 'mark', x, y, ttl: 0.6, col: '#93c5fd' });
}
export function orderAttack(G: Battle, l: Unit[], t: Unit) { for (const u of mine(G, l)) { freed(u); u.order = { k: 'attack', t }; u.target = t; u.aiT = 0; } fx(G, { k: 'mark', x: t.x, y: t.y, ttl: 0.6, col: '#fca5a5' }); }
export function linePlan(l: Unit[], a: { x: number; y: number }, b: { x: number; y: number }, toward: { x: number; y: number }) {
  let len = hyp(b.x - a.x, b.y - a.y) || 1; const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len; let nx = -uy, ny = ux;
  if ((toward.x - (a.x + b.x) / 2) * nx + (toward.y - (a.y + b.y) / 2) * ny < 0) { nx = -nx; ny = -ny; }
  const need = (l.length - 1) * 30; let s = { x: a.x, y: a.y }; if (len < need) { const e = (need - len) / 2; s = { x: a.x - ux * e, y: a.y - uy * e }; len = need; }
  const S = [...l].sort((p, q) => p.x * ux + p.y * uy - (q.x * ux + q.y * uy));
  return { nx, ny, pts: S.map((u, i) => { const t = S.length === 1 ? 0.5 : i / (S.length - 1); return { u, x: s.x + ux * len * t, y: s.y + uy * len * t }; }) };
}
export function orderLine(G: Battle, l: Unit[], a: { x: number; y: number }, b: { x: number; y: number }) {
  const L = mine(G, l); if (!L.length) return;
  const P = linePlan(L, a, b, { x: W, y: H / 2 });
  for (const p of P.pts) { freed(p.u); goTo(p.u, p.x, p.y); p.u.ax = p.u.tx; p.u.ay = p.u.ty; p.u.tfx = P.nx; p.u.tfy = P.ny; }
}

/* ---------- result ---------- */
export function result(G: Battle): BattleResult {
  const units: UnitResult[] = [];
  for (const u of G.U) {
    if (u.type !== 'sq' && u.type !== 'hero') continue;
    units.push({ ref: u.ref, side: u.side, type: u.type, name: u.name, suits: u.type === 'sq' ? nAlive(u) : 0, hpPct: u.type === 'hero' ? clamp(u.hp / u.max, 0, 1) : 1,
      destroyed: u.type === 'hero' && u.dead, kia: u.kia, ejected: u.ejected, crashed: u.crashed, injured: u.injured || u.ejected, fled: u.gone || u.routing, eliteKia: u.eliteKia, rec: u.rec, maxHp: u.max, lastM: u.lastM, kind: u.kind });
  }
  const lost = (s: Side) => G.U.some(u => u.type === 'ship' && u.side === s && u.hp <= 0);
  return { outcome: G.over?.outcome ?? 'draw', why: G.over?.why ?? '', t: G.t, units, duels: G.duels, banked: G.banked, score: G.score, shipLost: [lost(0), lost(1)], maDown: G.maDown, swDown: G.swDown };
}
