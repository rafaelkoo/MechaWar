// The battle simulation. Pure rules: no drawing, no DOM. The renderer only reads this state,
// so battles can be run headless (tests, AI vs AI) and the renderer can be swapped later.
import { FAR_SHOT, PILOT_CAP, ABILITY_CD, ASSIST, AWAKEN, BASE_W, DT, SHIP_RULES, setMapW, shipSpecOf, type ShipSpec, INFECT, SWARM, SWEEP, LIMITER, FIN, MAP, SAT, NEURAL, OVERDRIVE, odOf, RESONANCE, HUMAN, humanOf, QUANTUM, TYPE, HANDS, KITE, BLADE, PARTS_HIT, type Intent, FRAMES, H, KILL_XP, MASS_GEN, RANK_POINTS, RANK_XP, RNG, RULES, SHIP, SQUAD_RANK_XP, TURRET, VARIANTS, W, WEAPONS, WEAPON_TIER, clamp, curve } from '../core/config';
import type { ArmyDef, BattleResult, Duel, HeroDef, LegendSpec, Loot, MType, Method, Pursuit, Rec, Side, SquadDef, Stance, Stats, Tal, UnitResult, VarKey, Weapon } from '../core/types';
import { Terrain, inBld, inForest, inWater, losBlocked, onHill, waypoint } from './terrain';
import { chaseScore, commander, manual, think } from './ai';
import { HERO_KEYS, SQUAD_KEYS, SQUAD_POINTS, SQUAD_STAT_CAP, STAT_LABEL, StatKey, TOUGH_HP, VAR_GROW, allocate, newGrow, squadStats, typicalGains } from '../core/levels';

export type UType = 'sq' | 'hero' | 'ship' | 'turret';
/** An ace's way of fighting. */
export type Style = 'shooter' | 'gunner' | 'duelist' | 'raider' | 'heavy' | 'caster';
export const STYLES: Record<Style, string> = { shooter: 'keeps its distance and backs away from a blade, still shooting; only a quicker blade catches it, and then it parries with its knife', gunner: 'circles at middle range and shoots', duelist: 'closes in, trades blows, breaks away and comes again', raider: 'dashes in, strikes, and runs out to range again', heavy: 'holds its ground and walks forward slowly, shield to the front', caster: 'stays wide at lock-on range, keeping as many targets in reach as it can' };
export interface SuitRT { hp: number; max: number; x: number; y: number; dead: boolean; /** Parts broken on this squad suit. */ arm?: boolean; head?: boolean; legs?: boolean }
export interface WInst { w: Weapon; ammo: number; max: number; carry: number; dmg: number; att: number; prec: number; /** The arm or backpack that held it is broken. */ broken?: boolean; /** Time to the next volley (volley pods). */ volT?: number }
/** One remote pod: where it is now and the target it is working on. */
export interface Pod { x: number; y: number; t: Unit | null; w: string; gone?: boolean; /** Hits it takes before it is shot down. */ hp: number;
  /** Blade pods: the angle of the current pass, which side of the target it is heading for, strikes owed to the target, and the heading it is flying (for drawing). */ pa?: number; ps?: number; owe?: number; dir?: number }
export interface Pile { x: number; y: number; loot: Loot; taken: boolean; by: number; prog: number; glint: boolean }
export interface CP { x: number; y: number; owner: -1 | 0 | 1; prog: number }
export interface Prompt { hero: Unit; target: Unit; chase: boolean; reason: string; t: number }
export interface Fx { k: 'shot' | 'slash' | 'boom' | 'mark' | 'txt' | 'trail' | 'ring' | 'call' | 'spark' | 'num' | 'dodge' | 'block' | 'quantum'; x: number; y: number; x2: number; y2: number; r: number; s: string; col: string; ttl: number; max: number }
export interface Unit {
  /** A legend of the Legends' Arena: their move's state (time left, cooldown, the target it is on, a counter and who it has struck). */ leg: (LegendSpec & { cdT: number; t: number; tgt: Unit | null; k: number; fac: number; hit: number[]; done: boolean }) | null;
  /** What kind of human the pilot is (index into `HUMAN.names`), and the wait before a True Innovator can shift again. */ human: number; qT: number;
  /** The level of the type's specialty, and what it has spent this battle: grit, focus bursts (time left, uses), psycho wave, quantum field; the next shot at a pod. */ hl: number; gritUsed: boolean;
  /** An ace's hands: which kind of hand weapon is out ('r' gun, 'm' blade), the time left switching; and its duel moves (breaking away, time in melee, circling). */ hand: 'r' | 't' | 'm'; handT: number; /** How many weapons are in the hands (the rest are on the backpack), and which of them are out now. */ hands: number; inHand: WInst[];
  /** How this ace fights, from its frame, its weapons and the pilot's Shooting against Melee (see `STYLES`). */ style: Style; /** Seconds left of a kite (shooter backing off a blade) or a rush (blade boosting after a fleeing target). */ kiteT: number; rushT: number; duelT: number; meleeT: number; dax: number; day: number; orbit: number; orbitT: number; burstT: number; burstN: number; psyUsed: boolean; fieldUsed: boolean; podShotT: number;
  /** Remote pods held back for this long (a psycho wave, a beast's field). */ podOffT: number;
  id: number; side: Side; type: UType; name: string; role: string; ref: string; kind: string; sqRank: number; /** A squad's highest level and stat limit. */ sqMax: number; sqCap: number; /** A pilot's stat limit above the usual (Beyond the limit). */ over: number;
  x: number; y: number; fx: number; fy: number; tx: number; ty: number; tfx: number; tfy: number; ax: number; ay: number;
  rad: number; speed: number; boost: number; moving: boolean; wp: WInst[]; arm: number; tier: number; mob: number; st: Stats; rank: number;
  attMod: number; defMod: number; hp: number; max: number; suits: SuitRT[];
  morale: number; routing: boolean; routs: number; rallyT: number; gone: boolean; dead: boolean; kia: boolean; ejected: boolean; crashed: boolean; injured: boolean; eliteKia: boolean; evade: number; fate: number; flee: boolean; downBy?: Side; /** The main character's talents in battle. */ tal?: Tal; legsCut?: boolean; /** Where they aim, part hits taken and parts broken (aces), surrendered or blown up. */ intent: Intent; fanatic: boolean; /** Cuts the fuse of whatever it disables (the main character on the fuse-cutter's path), and who last broke a part of this unit. */ defuse?: boolean; brokeBy?: string; /** The main character: their big moments are written down for the fight review. */ star?: boolean; phit: Record<string, number>; broke: Set<string>; surr: boolean; blew: boolean; /** Gen 8+ suit traits. */ trt?: Set<string>;
  focus: number; maxF: number; heat: number; hot: boolean; state: 'idle' | 'returning' | 'docked'; held: boolean; emergency: boolean; dockT: number; waitT: number; burnT: number; wx: number; wy: number; wgx: number; wgy: number; wT: number;
  order: { k: 'attack'; t: Unit } | null; target: Unit | null; fireT: Unit | null; chase: { t: Unit; minD: number; minT: number } | null;
  ai: boolean; aggr: number; pursuit: Pursuit; resup: boolean; withdraw: boolean; pulled: boolean; lockB: number; locked: Unit[]; lockT: number; shieldHp: number; shieldMax: number; shieldAll: boolean; guard: Unit | null; guardT: number; guardCd: number; gen: number; xp0: number; max0: number; suitHp: number; grow: Stats; ups: StatKey[]; spot: { x: number; y: number; tid: number; until: number } | null;
  firedT: number; jamT: number; jamCd: number; jamN: number; underT: number; flankT: number; flankL: number; headT: number; backT: number; slowT: number; stunT: number; aiT: number; scanT: number;
  engaged: boolean; auraOn: boolean; fearOn: boolean; awake: boolean;
  sight: number; repair: number; shield: boolean; elite: boolean; aura: number; rival: boolean; col: string;
  ability: string | null; abLvl: number; abCd: number; abOn: boolean; abT: number;
  /** Limiter release: has it, seconds left on, seconds spent afterwards, cooldown. */ lim: boolean; limT: number; limX: number; limCd: number;
  /** Gen 7 to 10: overdrive (on, spent, cooldown), neural link, awakening (on, used), resonance field (on, used); `silT` = cannot fire. */
  /** Sweep beam (Gen 10): has it, cooldown. */ swp: boolean; swpCd: number;
  /** Remote pods in the air. Fin barrier: on for `finT` s, ready again after `finCd`. Held in place by a wired claw for `snT` s. */ pods: Pod[]; fin: boolean; finT: number; finCd: number; snT: number;
  /** A wide-area backpack weapon: which, time to ready, uses left; the satellite cannon's charge and aim. */ wide: 'map' | 'sat' | null; wideCd: number; wideN: number; satT: number; satAng: number;
  /** A mothership: aces that can land at once, its main cannon (null when it has none), cooldown, and charging warning. */ slots: number; beam: ShipSpec['beam']; bmCd: number; bmCharge?: { t: number; ang: number; range: number; width: number } | null; shipLv: ShipSpec['lv'];
  /** Cooldown between Newtype cannon-evasion callouts. */ ntT?: number;
  /** A swarm unit: never breaks. `inf`: how far the swarm has got into this unit (0 to 100; at 100 it turns). */ sw: boolean; inf: number;
  od: boolean; odT: number; odX: number; odCd: number; nl: boolean; aw: boolean; awT: number; awUsed: boolean; rs: boolean; rsT: number; rsUsed: boolean; silT: number;
  /** Dash-through: time left in the current run, cooldown, where it ends, who has been struck on this run, and counters. */
  passT: number; passCd: number; px: number; py: number; passHit: number[]; passN: number; passHitN: number;
  grudge: string[]; fear: string[]; adapted: Method[]; tri: Partial<Record<Method, number>>; traits: string[]; shots: number; counterT: number; lastM: Method;
  load: Loot[]; cap: number; pile: Pile | null; lastHit: Map<number, number>; att: Map<number, number>; vis: boolean[]; rec: Rec; canT: number;
}
export interface BattleSetup {
  seed: number; terrain: Terrain; type: MType; armies: [ArmyDef, ArmyDef]; cps?: [number, number][]; piles?: { x: number; y: number; loot: Loot }[];
  events?: { t: number; army: ArmyDef; msg: string; side?: Side; edge?: 'top' | 'bottom' }[]; fx?: boolean; cmdAI?: [boolean, boolean]; smart?: [boolean, boolean]; stance?: [Stance, Stance]; skipDeploy?: boolean; holdT?: number;
  /** The main character's unit (ace or squad id): their moments are written down. */ star?: string;
  /** A three-way battle: a second enemy army (side 2) with its own mothership, fighting side 1 as well as you. With `coalition` sides 1 and 2 fight together against you. */
  third?: ArmyDef; coalition?: boolean;
  /** What wins a three-way battle: destroy N enemy suits (quota), sink one side's mothership (flagship), make N enemy units give up or lose their weapons (pacify), or clear the field. */
  obj?: Objective;
  /** The swarm battle: the enemy side is the core and endless waves. `breaker` is the ace the AI sends into the core. */ swarm?: { breaker: string };
  /** The Legends' Arena: aces only, no ships; decided on health left when time runs out. */ arena?: boolean;
}
export interface Objective { k: 'quota' | 'flagship' | 'pacify' | 'clear'; n?: number; target?: Side }
export interface Battle {
  /** A three-way battle and what wins it; `pac` the enemy units disarmed so far. */ threeWay?: boolean; obj?: Objective; pac?: Set<number>;
  /** The main character's big moments in this battle (seconds, kind, who and what), for the fight review. */ hl: HL[];
  /** A disabled enemy that blew itself up and hit one of your units: the moment of the main character's one big turn. */ turn?: { by: string; enemy: string; hit: string };
  t: number; nid: number; rng: RNG; U: Unit[]; byId: Map<number, Unit>; FX: Fx[]; fx: boolean; terr: Terrain; type: MType; phase: 'deploy' | 'fight';
  over: { outcome: BattleResult['outcome']; why: string } | null; stance: Stance[]; cmdAI: boolean[]; smart: boolean[]; cmdT: number; visT: number;
  /** The swarm battle: seconds at the core so far, waves sent, when the next comes, the ace the AI sends in. */ swarm?: { prog: number; wave: number; next: number; by: string; told: boolean; downed: number; open: boolean; turned: string[]; spent: string[]; cnt: number; str: number; openAt: number };
  /** The Legends' Arena, and the share of damage that reaches a legend (more legends together each take more). */ arena?: boolean; legTake: number;
  guards: number; /** Resonance fields opened in this battle (a quick check before looking for one). */ rsOn: number; capPlan: number[]; msgs: { s: string; t: number }[]; prompts: Prompt[]; cps: CP[]; score: [number, number]; piles: Pile[]; banked: Loot[];
  events: { t: number; army: ArmyDef; msg: string; side?: Side; edge?: 'top' | 'bottom' }[]; duels: Duel[]; blocks: number[][]; holdT: number; limit: number;
}

/* ---------- small helpers ---------- */
const hyp = Math.hypot;
export const d2 = (a: { x: number; y: number }, b: { x: number; y: number }) => hyp(a.x - b.x, a.y - b.y);
export const effD = (a: Unit, b: Unit) => Math.max(0, d2(a, b) - a.rad - b.rad);
export const nAlive = (u: Unit) => { let n = 0; for (const s of u.suits) if (!s.dead) n++; return n; };
export function alive(u: Unit): boolean { return u.type === 'sq' ? !u.gone && u.suits.some(s => !s.dead) : !u.dead && !u.gone && u.hp > 0; }
/** On the field and able to be shot at (not inside the mothership). */
export const targetable = (u: Unit) => alive(u) && u.state !== 'docked';
/** Able to act on orders. */
export const active = (u: Unit) => targetable(u) && !u.routing;
/** Whether two sides fight on the same side: always for the same side; sides 1 and 2 too once they have joined against you (a coalition). */
let COAL = false;
export const same = (a: Side, b: Side) => a === b || (COAL && a !== 0 && b !== 0);
/** The nearest mothership this unit is fighting (in a three-way battle there can be two). */
export const foeShip = (G: Battle, u: Unit) => { let best: Unit | undefined, bd = 1e12; for (const o of G.U) if (o.type === 'ship' && o.hp > 0 && !same(o.side, u.side)) { const d = d2(o, u); if (d < bd) { bd = d; best = o; } } return best; };
export const ship = (G: Battle, s: Side) => G.U.find(u => u.type === 'ship' && u.side === s && u.hp > 0);
export const visEnemies = (G: Battle, side: Side) => G.U.filter(u => !same(u.side, side) && targetable(u) && u.vis[side] && (u.type !== 'turret' || u.awake));
export const focusPen = (h: Unit) => (h.maxF ? Math.floor((1 - h.focus / h.maxF) / RULES.focusPenStep + 1e-6) : 0);
export function heavyFire(G: Battle, s: Unit): boolean { let n = 0; for (const [, t] of s.att) if (G.t - t < SHIP.heavyFireWindow) n++; return n >= SHIP.heavyFireUnits; }
export function slotsFree(G: Battle, side: Side): number {
  const used = G.U.filter(u => u.side === side && u.type === 'hero' && !u.dead && u.state === 'docked').length;
  return (ship(G, side)?.slots ?? SHIP.slots) - used - G.blocks[side].filter(t => t > G.t).length;
}
export function maxRange(u: Unit): number { let m = 0; for (const x of u.wp) if (x.ammo > 0) m = Math.max(m, x.w.rng); return m; }
export function msg(G: Battle, s: string) { G.msgs.push({ s, t: G.t }); if (G.msgs.length > 40) G.msgs.shift(); }
function fx(G: Battle, f: Partial<Fx> & { k: Fx['k']; ttl: number }) { if (G.fx && G.FX.length < 800) G.FX.push({ x: 0, y: 0, x2: 0, y2: 0, r: 0, s: '', col: '#fff', max: f.ttl, ...f }); }
const newRec = (): Rec => ({ kills: [0, 0, 0, 0, 0, 0], killXP: 0, assistXP: 0, taken: 0, dmg: { melee: 0, rifle: 0, sniper: 0, artillery: 0 }, flank: 0, total: 0, hits: 0, weak: 0, dodged: 0, shotAt: 0, minHp: 1, lost: 0, heroKills: [], part: false });
const sideName = (G: Battle, s: Side) => (s === 0 ? 'Your' : s === 1 ? 'Enemy' : G.threeWay ? 'Second enemy' : 'Third-force');
const SIDES: Side[] = [0, 1, 2];

/* ---------- building units ---------- */
function base(G: Battle, side: Side, type: UType, name: string, x: number, y: number): Unit {
  const f = side ? -1 : 1;
  const u: Unit = {
    id: ++G.nid, side, type, name, role: '', ref: '', kind: '', sqRank: 0, sqMax: 5, sqCap: SQUAD_STAT_CAP, over: 0, x, y, fx: f, fy: 0, tx: x, ty: y, tfx: f, tfy: 0, ax: x, ay: y,
    rad: 10, speed: 0, boost: 0, moving: false, wp: [], arm: 0, tier: 1, mob: 0, st: { re: 3, pi: 3, sh: 3, me: 3, en: 3, co: 0 }, rank: 1,
    attMod: 0, defMod: 0, hp: 1, max: 1, suits: [], morale: 100, routing: false, routs: 0, rallyT: 0, gone: false, dead: false, kia: false, ejected: false, crashed: false, injured: false, eliteKia: false, evade: 0, fate: 0, flee: false,
    focus: 0, maxF: 0, heat: 0, hot: false, state: 'idle', held: false, emergency: false, dockT: 0, waitT: 0, burnT: 0, wx: x, wy: y, wgx: -999, wgy: -999, wT: 0, order: null, target: null, fireT: null, chase: null,
    ai: true, aggr: 1, pursuit: 'judge', resup: false, withdraw: false, pulled: false, lockB: 0, locked: [], lockT: -9, shieldHp: 0, shieldMax: 0, shieldAll: false, guard: null, guardT: 0, guardCd: 0, gen: 1, xp0: 0, max0: 1, suitHp: 0, grow: newGrow(), ups: [], spot: null, firedT: 0, jamT: 0, jamCd: 3, jamN: 0, underT: 99, flankT: 0, flankL: 0, headT: 0, backT: 0, slowT: 0, stunT: 0, aiT: G.rng.next() * 0.5, scanT: 0,
    engaged: false, auraOn: false, fearOn: false, awake: true, sight: 80, repair: 0, shield: false, elite: false, aura: 0, rival: false, col: '',
    ability: null, abLvl: 0, abCd: 0, abOn: false, abT: 0, lim: false, limT: 0, limX: 0, limCd: 0, swp: false, swpCd: 0, pods: [], fin: false, finT: 0, finCd: 0, snT: 0, wide: null, wideCd: 0, wideN: 0, satT: 0, satAng: 0, slots: 0, beam: null, bmCd: 0, shipLv: undefined, sw: false, inf: 0, od: false, odT: 0, odX: 0, odCd: 0, nl: false, aw: false, awT: 0, awUsed: false, rs: false, rsT: 0, rsUsed: false, silT: 0, passT: 0, passCd: 0, px: 0, py: 0, passHit: [], passN: 0, passHitN: 0, grudge: [], fear: [], adapted: [], tri: {}, traits: [], shots: 0, counterT: 0, lastM: 'rifle',
    leg: null, human: 0, qT: 0, hl: 1, hand: 'r', handT: 0, hands: 2, inHand: [], intent: 'any', fanatic: false, phit: {}, broke: new Set(), surr: false, blew: false, style: 'gunner', kiteT: 0, rushT: 0, duelT: 0, meleeT: 0, dax: 0, day: 0, orbit: 1, orbitT: 0, gritUsed: false, burstT: 0, burstN: 0, psyUsed: false, fieldUsed: false, podShotT: 1, podOffT: 0, load: [], cap: 0, pile: null, lastHit: new Map(), att: new Map(), vis: [side === 0, side === 1, side === 2], rec: newRec(), canT: 2,
  };
  G.U.push(u); G.byId.set(u.id, u); return u;
}
const wi = (w: Weapon, n = 1, dmg = 1, att = 0, prec = 0): WInst => ({ w, ammo: w.ammo * n, max: w.ammo * n, carry: 0, dmg, att, prec });
function mkSquad(G: Battle, side: Side, d: SquadDef, x: number, y: number): Unit {
  const v = VARIANTS[d.variant], f = FRAMES[v.fr], g = MASS_GEN[d.gen ?? 1]!, st = squadStats([...(d.gains ?? typicalGains(d.variant, d.rank)), ...(d.elite?.gains ?? [])], g.st), base0 = f.hp * g.hp, hp = Math.round(base0 * (1 + TOUGH_HP * (st.en - 3 - g.st))), u = base(G, side, 'sq', d.name, x, y);
  Object.assign(u, { role: v.role, ref: d.ref, kind: d.variant, sqRank: d.rank, sqMax: d.maxRank ?? 5, sqCap: d.statCap ?? SQUAD_STAT_CAP, gen: d.gen ?? 1, arm: f.arm + g.arm + (v.armB || 0), tier: f.tier + (v.armB ? 1 : 0), mob: f.mob, speed: f.walk, boost: f.walk,
    st, xp0: d.xp ?? 0, suitHp: base0, grow: d.grow ? { ...d.grow } : newGrow(), rank: d.elite ? 3 : Math.min(3, 1 + d.rank), sight: v.role === 'sniper' ? 120 : 80, repair: v.repair || 0, shield: !!v.shield,
    elite: !!d.elite, aura: d.elite ? RULES.auraBase + d.elite.co * RULES.auraPer : 0, ai: d.ai, aggr: d.aggr, cap: 3 });
  u.wp = v.w.map(id => wi(WEAPONS[id], d.suits, g.dmg));
  const sx = d.swarm ? G.swarm?.str ?? 1 : 1, hpx = d.swarm ? Math.round(hp * SWARM.hp * sx) : hp;
  if (d.swarm) { u.sw = true; u.speed *= SWARM.speed; u.boost *= SWARM.speed; u.shield = false; u.arm = 1; u.sight = 140; }
  for (let i = 0; i < d.suits; i++) u.suits.push({ hp: hpx, max: hpx, x, y: y + (i - 2) * 7, dead: false });
  u.max = u.hp = u.max0 = hpx * d.suits;
  return u;
}
function mkHero(G: Battle, side: Side, d: HeroDef, x: number, y: number): Unit {
  const u = base(G, side, 'hero', d.name, x, y), sp = d.spec, st = { ...d.stats };
  for (const k of Object.keys(st) as (keyof Stats)[]) st[k] = Math.floor(st[k]);
  if ((d.tri.melee || 0) >= 3) st.me += 2;
  if ((d.tri.rifle || 0) >= 3 || (d.tri.sniper || 0) >= 3 || (d.tri.artillery || 0) >= 3) st.sh += 2;
  Object.assign(u, { role: 'ace', ref: d.ref, kind: d.look, rad: 3, arm: sp.arm, tier: sp.tier, mob: sp.mob, speed: sp.walk, boost: sp.boost, st, rank: d.rank, attMod: sp.attMod, defMod: sp.defMod,
    max: sp.hp, hp: Math.max(1, sp.hp * d.hpPct), maxF: st.en * 10 + (d.traits.includes('Iron nerves') ? 15 : 0), sight: sp.sight, repair: sp.selfRepair, shield: sp.shield, shieldAll: !!sp.shieldAll, shieldHp: sp.shield ? RULES.shieldHp : 0, shieldMax: sp.shield ? RULES.shieldHp : 0, lockB: sp.lockB,
    ability: sp.abLvl > 0 ? sp.ability : null, abLvl: sp.abLvl, lim: !!sp.limiter, od: (sp.sgen ?? 0) >= OVERDRIVE.gen, nl: (sp.sgen ?? 0) >= NEURAL.gen, aw: (sp.sgen ?? 0) >= AWAKEN.gen, rs: (sp.sgen ?? 0) >= RESONANCE.gen, swp: (sp.sgen ?? 0) >= SWEEP.gen, grudge: d.grudge, fear: d.fear, adapted: d.adapted, tri: d.tri, traits: d.traits, ai: d.ai, aggr: d.aggr, pursuit: d.pursuit,
    rival: d.rival, over: d.over ?? 0, evade: d.evade ?? 0, fate: d.fate ?? 0, flee: !!d.flee, col: d.col, aura: d.aura ? RULES.auraBase + st.co * RULES.auraPer : 0, cap: 1, xp0: d.xp ?? RANK_XP[d.rank], max0: sp.hp, grow: d.grow ? { ...d.grow } : newGrow() });
  u.focus = u.maxF;
  u.hands = sp.hands ?? 2;
  u.intent = d.intent ?? 'any'; u.fanatic = !!d.fanatic; u.defuse = !!d.defuse; u.star = !!d.star;
  if (sp.traits?.length) { u.trt = new Set(sp.traits); if (u.trt.has('bulwark') && u.shieldMax) { u.shieldHp += 100; u.shieldMax += 100; } if (u.trt.has('psyframe')) u.defMod += 1; }
  if (d.tal) { const t = (u.tal = d.tal); if (t.hp) { u.max *= 1 + t.hp; u.max0 = u.max; u.hp = Math.max(1, u.max * d.hpPct); } if (t.spd) { u.speed *= 1 + t.spd; u.boost *= 1 + t.spd; } }
  { const lin = d.look.split('-')[0], H = sp.weapons.slice(0, u.hands).map(w => WEAPONS[w.id]), gun = H.some(w => !w.melee), big = H.some(w => w.id === 'gsw' || w.id === 'lnc'), long = H.some(w => !w.melee && w.rng >= 100);
    u.style = lin === 'fortress' ? 'heavy' : lin === 'multilock' ? 'caster' : lin === 'raider' ? 'raider' : lin === 'blade' || big || !gun || H[0]?.melee || st.me >= st.sh + 2 ? 'duelist' : lin === 'marksman' || long || st.sh >= st.me + 2 ? 'shooter' : 'gunner'; }
  u.gen = sp.sgen ?? u.gen; u.human = d.human ?? humanOf(d.stats.re); u.hl = clamp(d.hl ?? 1, 1, 3);
  if (u.human === 1) u.st.re += TYPE.boostRe[u.hl - 1]; // Enhanced: reflexes pushed past the body
  if (d.legend) { const L = d.legend; u.leg = { ...L, cdT: L.first, t: 0, tgt: null, k: 0, fac: 1, hit: [], done: false }; u.max = u.max0 = Math.round(u.max * L.hp); u.hp = Math.max(1, u.max * d.hpPct); u.speed *= L.spd; u.boost *= L.spd; }
  u.fin = !!sp.fin; u.wide = sp.wide ?? null; u.wideN = sp.wide === 'map' ? MAP.uses : sp.wide === 'sat' ? 1 : 0; u.wideCd = sp.wide === 'map' ? MAP.first : SAT.first;
  for (const ws of sp.weapons) { const w = WEAPONS[ws.id]; for (let i = 0; i < (w.pods ? w.pods + (sp.traits?.includes('bay') ? 2 : 0) : 0); i++) u.pods.push({ x, y, t: null, w: w.id, hp: w.id === 'sword' || w.id === 'fin' ? 2 : 1 }); }
  u.wp = sp.weapons.map(ws => { const w = WEAPONS[ws.id], t = WEAPON_TIER[ws.tier]!, tr = d.tri[w.method] || 0; return wi(w, 1, t.dmg * (tr >= 1 ? 1.15 : 1), t.att + (tr >= 1 ? 1 : 0), tr >= 2 ? 2 : 0); });
  if (d.held) { u.state = 'docked'; u.held = true; }
  return u;
}
function mkShip(G: Battle, side: Side, spec: ShipSpec = shipSpecOf({ hull: 1, guns: 1, beam: 0, engine: 1, hangar: 1 }), cy = H / 2): Unit {
  const u = base(G, side, 'ship', side === 2 ? 'Second enemy mothership' : side ? 'Enemy mothership' : 'Your mothership', side ? W - 60 : 60, cy);
  Object.assign(u, { hp: spec.hp, max: spec.hp, arm: spec.arm, tier: 5, rad: 28, sight: 150, vis: [true, true, true], wp: [wi({ ...SHIP.aa, dmg: spec.aaDmg, rng: spec.aaRng }, 4), wi(SHIP.cannon, 2)], speed: spec.speed, boost: spec.speed, slots: spec.slots, beam: spec.beam, bmCd: SHIP_RULES.first, shipLv: spec.lv });
  u.fx = side ? -1 : 1; u.fy = 0;
  return u;
}
function mkTurret(G: Battle, x: number, y: number): Unit {
  const u = base(G, 1, 'turret', 'Old turret', x, y);
  Object.assign(u, { hp: TURRET.hp, max: TURRET.hp, arm: TURRET.arm, tier: 3, rad: 5, sight: 90, awake: false, wp: [wi(TURRET.gun, 1)] });
  return u;
}
/** Default positions: fighters in front, shooters and support behind, aces on the wings. */
function placeArmy(G: Battle, side: Side, a: ArmyDef, edge = false, cy = H / 2, per = 14) {
  const mx = (x: number) => (side ? W - x : x), front: SquadDef[] = [], back: SquadDef[] = [];
  for (const s of a.squads) (['sniper', 'artillery', 'support'].includes(VARIANTS[s.variant].role) ? back : front).push(s);
  const col = (l: SquadDef[], x: number) => l.forEach((s, i) => {
    const c = Math.floor(i / per), n = Math.min(per, l.length - c * per), y = cy + ((i % per) - (n - 1) / 2) * 38;
    mkSquad(G, side, s, s.x ?? mx(edge ? x - 190 : x - c * 34), s.y ?? clamp(y, 30, H - 30));
  });
  col(front, 235); col(back, 165);
  a.heroes.forEach((h, i) => mkHero(G, side, h, h.x ?? mx(edge ? 20 : 200), h.y ?? clamp(cy + (i % 2 ? 1 : -1) * ((per < 14 ? 60 : 150) + Math.floor(i / 2) * 40), 30, H - 30)));
}

export function createBattle(s: BattleSetup): Battle {
  setMapW(s.terrain.w ?? BASE_W); // every battle is 960 m long but the swarm battle
  // stance, cmdAI and smart carry a third entry for the third force: no commander, always attacking
  const G: Battle = { hl: [],
    t: 0, nid: 0, rng: new RNG(s.seed), U: [], byId: new Map(), FX: [], fx: s.fx ?? false, terr: s.terrain, type: s.type, phase: s.skipDeploy ? 'fight' : 'deploy', over: null,
    stance: [...(s.stance ?? ['advance', 'advance']), 'allout'], cmdAI: [...(s.cmdAI ?? [false, true]), false], smart: [...(s.smart ?? [true, true]), true], cmdT: 0, visT: 0, guards: 0, rsOn: 0, legTake: 1, capPlan: [-1, -1, -1], msgs: [], prompts: [],
    cps: (s.cps ?? []).map(c => ({ x: c[0], y: c[1], owner: -1, prog: 0 })), score: [0, 0],
    piles: (s.piles ?? []).map(p => ({ ...p, taken: false, by: 0, prog: 0, glint: false })), banked: [],
    events: [...(s.events ?? [])].sort((a, b) => a.t - b.t), duels: [], blocks: [[], [], []], holdT: s.holdT ?? RULES.holdT, limit: s.type === 'scrap' ? RULES.scrapT : RULES.limit,
  };
  COAL = !!s.coalition;
  if (s.third) { // three-way: the two armies share the far end, one high and one low, close enough to fight each other; you come in from your end
    G.threeWay = true; G.obj = s.obj ?? { k: 'clear' }; G.cmdAI[2] = true; G.stance[2] = 'advance';
    const a0 = s.armies[0]; if (a0.ship) mkShip(G, 0, a0.shipSpec); placeArmy(G, 0, { ...a0, heroes: a0.heroes.map((h, i) => ({ ...h, x: h.x ?? W * 0.42, y: h.y ?? clamp(H / 2 + (i % 2 ? 1 : -1) * (40 + Math.floor(i / 2) * 50), 30, H - 30) })) }); // your aces launch close to where the armies meet
    for (const [side, a, cy] of [[1, s.armies[1], H * 0.27], [2, s.third, H * 0.73]] as [Side, ArmyDef, number][]) { if (a.ship) mkShip(G, side, a.shipSpec, cy); placeArmy(G, side, a, false, cy, 6); }
  } else for (const side of [0, 1] as const) {
    const a = s.armies[side];
    if (a.ship) mkShip(G, side, a.shipSpec);
    placeArmy(G, side, a);
    for (const t of a.turrets ?? []) mkTurret(G, t[0], t[1]);
  }
  if (s.arena) { G.arena = true; G.limit = LEG_LIMIT; G.legTake = LEG_TAKE * (1 + LEG_TEAM * (G.U.filter(u => u.leg).length - 1)); }
  if (s.swarm) { // the enemy has no army of its own: a core that cannot move, and the waves that come out of it
    const core = G.U.find(u => u.type === 'ship' && u.side === 1) ?? mkShip(G, 1);
    Object.assign(core, { speed: 0, beam: null, name: 'The core', hp: SWARM.coreHp, max: SWARM.coreHp, arm: SWARM.coreArm, rad: SWARM.coreR, x: W - 90, y: H / 2, sight: 220 });
    const home = G.U.find(u => u.type === 'ship' && u.side === 0); if (home) home.hp = home.max = SWARM.shipHp; // the mothership is the line to hold
    const per = Math.max(1, G.U.filter(u => u.side === 0 && u.type === 'hero').length / SWARM.aces), cnt = Math.min(SWARM.cntMax, per);
    G.swarm = { prog: 0, wave: 0, next: SWARM.first, by: s.swarm.breaker, told: false, downed: 0, open: false, turned: [], spent: [], cnt, str: Math.sqrt(per / cnt), openAt: Math.round(SWARM.openAt * per ** SWARM.openExp / 100) * 100 }; G.limit = SWARM.limit;
  }
  if (s.star) for (const u of G.U) if (u.side === 0 && u.ref === s.star) u.star = true;
  updVis(G);
  return G;
}
export function startFight(G: Battle) { G.phase = 'fight'; for (const u of G.U) { u.tx = u.ax = u.x; u.ty = u.ay = u.y; } updVis(G); }

/* ---------- sight ---------- */
function updVis(G: Battle) {
  if (G.arena) { for (const u of G.U) u.vis = [true, true, true]; return; } // a duel in the open: everyone sees everyone
  const T = G.terr, third = G.U.some(w => w.side === 2); // without a third force on the field nobody needs to be seen by it
  for (const u of G.U) {
    if (u.type === 'ship') continue;
    u.vis[u.side] = true;
    for (const o of SIDES) {
    if (o === u.side || (o === 2 && !third)) continue;
    if (!targetable(u)) { u.vis[o] = false; continue; }
    const hid = u.type !== 'turret' && inForest(T, u.x, u.y) && u.firedT <= 0; let v = u.firedT > 0 && u.type !== 'turret'; // muzzle flash: whoever has just fired can be seen, however far away
    if (v) { u.vis[o] = true; continue; }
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
  }
  // Elite auras and fear are refreshed on the same slow clock.
  for (const u of G.U) {
    if (u.type !== 'sq' && u.type !== 'hero') continue;
    u.auraOn = false; u.fearOn = false;
    if (!targetable(u)) continue;
    for (const o of G.U) {
      if (!targetable(o) || o === u) continue;
      if (same(o.side, u.side) && o.aura && !o.routing && d2(u, o) < o.aura) u.auraOn = true;
      if (!same(o.side, u.side) && o.type === 'hero' && u.fear.includes(o.ref) && d2(u, o) < RULES.fearRange) u.fearOn = true;
    }
  }
}

/* ---------- hit model ---------- */
/** 0 = hit from the front, 1 = side, 2 = rear. */
function flankOf(a: { x: number; y: number }, t: Unit): number { const dx = a.x - t.x, dy = a.y - t.y, d = hyp(dx, dy) || 1, dot = (dx * t.fx + dy * t.fy) / d; return dot > 0.5 ? 0 : dot < -0.5 ? 2 : 1; }
export function attScore(G: Battle, a: Unit, x: WInst, t: Unit): number {
  const w = x.w;
  if (w.fixed !== undefined) return w.fixed;
  let s = (w.melee ? a.st.me : a.st.sh) + w.att + x.att + a.attMod;
  if (!w.melee && onHill(G.terr, a.x, a.y) && !onHill(G.terr, t.x, t.y)) s += 1;
  if (!w.melee && a.engaged) s -= 2;
  if (a.headT > 0) s -= 2;
  if (a.routing) s -= 3;
  if (a.type === 'sq') s -= Math.min(3, a.suits.filter(q => !q.dead && q.head).length * PARTS_HIT.sqHead);
  if (a.state === 'returning') s -= RULES.retreatAtt;
  if (a.fearOn) s -= 3;
  if (a.type === 'hero') {
    if (a.grudge.includes(t.ref)) s += 2;
    if (a.broke.has('head')) s -= PARTS_HIT.headAtt; // the main camera is gone
    if (a.tal) { if (G.t < 20) s += a.tal.open ?? 0; if (a.hp < a.max * 0.3) s += a.tal.lastA ?? 0; if (t.type === 'hero') s += a.tal.aceAtt ?? 0; }
    if (t.type === 'hero' && a.traits.includes('Hunter')) s += 1;
    if (a.traits.includes(w.melee ? 'Duelist' : 'Gunner')) s += 1;
    if (a.abT > 0 && a.ability === 'overwatch' && !w.melee) s += 3;
    if (a.limT > 0) s += LIMITER.att; else if (a.limX > 0) s -= LIMITER.xAtt;
    if (a.awT > 0) s += AWAKEN.att;
    s += neural(a);
    if (a.leg) s += a.leg.att + (a.leg.t > 0 && a.leg.move === 'beast' ? 3 : 0);
    if (a.human === 1 && a.hp < a.max * TYPE.wild) s += 3; // Enhanced, losing control
    if (a.burstT > 0) s += 2;
    if (w.method === 'sniper' && (a.tri.sniper || 0) >= 2 && a.firedT <= 0) s += 6; // tailor-made rifle: the first shot from a quiet gun
    if (w.method === 'artillery' && (a.tri.artillery || 0) >= 2) s += 1;
  }
  return s;
}
export function defScore(G: Battle, t: Unit, a: Unit, w: Weapon, src: { x: number; y: number } = a): number {
  if (t.type === 'ship' || t.type === 'turret') return 0;
  let d = t.st.re + (a.leg ? Math.ceil(t.mob / 2) : t.mob) + t.defMod; // a legend reads how a suit moves: half its mobility counts against them
  if (t.passT > 0 && !w.melee) d += RULES.passDef; // hard to track while it is dashing through
  if (!w.melee && inForest(G.terr, t.x, t.y)) d += 2;
  if (t.shield && (t.shieldAll || flankOf(src, t) === 0)) d += 2;
  if (t.type === 'hero') {
    d -= focusPen(t);
    if (t.tal?.lastD && t.hp < t.max * 0.3) d += t.tal.lastD;
    if (t.state === 'returning') d -= RULES.retreatDef;
    if (t.abOn && t.ability === 'siege') d -= 2;
    if (t.limT > 0) d += LIMITER.def; else if (t.limX > 0) d -= LIMITER.xDef;
    if (t.odT > 0) d += odOf(t.gen).def;
    if (t.awT > 0) d += AWAKEN.def;
    d += neural(t);
    if (t.human === 1 && t.hp < t.max * TYPE.wild) d -= t.hl >= 3 ? 1 : 3;
    if (t.burstT > 0 && t.hl >= 2) d += 2;
    if (t.human === 3 && d2(src, t) > t.sight) d += 2; // Awakened: no shot comes as a surprise
    if (t.human === 4 && w.lock) d += 2;
    if (G.U.some(o => o !== t && same(o.side, t.side) && o.type === 'hero' && o.human === 4 && o.hl >= 2 && !o.dead && d2(o, t) < TYPE.innAura)) d += 1;
    if (t.leg) d += t.leg.def + (t.leg.t > 0 && (t.leg.move === 'insight' || t.leg.move === 'phantom') ? 40 : t.leg.t > 0 && t.leg.move === 'beast' ? 2 : 0);
    if (t.traits.includes('Survivor') && t.hp < t.max / 2) d += 1;
  }
  if (t.type === 'sq' && t.sqRank >= 3 && src !== a) d += 2; // a veteran squad gets out of the way of remote pods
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
  for (const [id, at] of t.lastHit) if (id !== a.id && G.t - at < 10) { const o = G.byId.get(id); if (o && same(o.side, a.side)) { o.rec.assistXP += KILL_XP[cls] * ASSIST; o.grow.co += KILL_XP[cls] * 4; } }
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
  const out = G.arena || G.rng.next() < curve(RULES.ejectBase + t.rank + (t.traits.includes('Unkillable') ? 2 : 0) + t.fate - (4 + Math.min(4, dmg / 25))); // the arena is a duel of honour: everyone ejects
  t.ejected = out; t.kia = !out; t.downBy = a.side;
  fx(G, { k: 'boom', x: t.x, y: t.y, r: 16, ttl: 0.7 });
  msg(G, `${t.name} was shot down — ${out ? 'the pilot ejected' : 'no ejection seen'}`);
  credit(G, a, t, t.rank >= 5 ? 5 : 4);
  if (a.type === 'hero') { a.rec.heroKills.push(t.ref); duel(G, a, t, w.method, 'destroyed'); }
  if (a.star) moment(G, a, a.hp < a.max * 0.2 ? 'brink_clutch' : 'cockpit_kill', { enemy: t.name, weapon: w.n });
  moraleAll(G, t.side, -10); moraleAll(G, a.side, 10);
}
/** Damage that lands on a shield: the shield's own strength goes first, whatever is left over reaches the suit. */
function soak(G: Battle, t: Unit, dmg: number, a: Unit, w: Weapon) {
  if (G.fx && t.type === 'hero') fx(G, { k: 'block', x: t.x, y: t.y, x2: a.x, y2: a.y, r: t.id, s: 'Blocked', col: '#7dd3fc', ttl: 0.4 });
  const s = Math.min(t.shieldHp, dmg); t.shieldHp -= s; t.rec.taken += s; t.rec.part = true; a.rec.part = true; t.lastHit.set(a.id, G.t); t.grow.en += s;
  if (t.shieldHp <= 0 && t.shieldMax > 0 && t.shield) { t.shield = false; fx(G, { k: 'boom', x: t.x, y: t.y, r: 6, ttl: 0.4 }); msg(G, `${t.name}'s shield is broken`); }
  if (dmg - s > 0.01) applyDamage(G, t, dmg - s, a, w, false);
}
/** The guard, if any, that stands in the line of fire from a to t. */
function coverOf(G: Battle, a: Unit, t: Unit): Unit | null {
  const dx = t.x - a.x, dy = t.y - a.y, L2 = dx * dx + dy * dy || 1;
  for (const g of G.U) {
    if (g.guard !== t || !same(g.side, t.side) || !targetable(g) || g.state !== 'idle') continue;
    const k = ((g.x - a.x) * dx + (g.y - a.y) * dy) / L2; if (k <= 0.05 || k >= 1) continue;
    if (hyp(g.x - (a.x + dx * k), g.y - (a.y + dy * k)) <= g.rad + RULES.guardW) return g;
  }
  return null;
}
/** What a guarded unit most needs covering from: whoever hit it last, or else the nearest enemy in view. */
function threatTo(G: Battle, wd: Unit): Unit | null {
  let best: Unit | null = null, bt = G.t - 4;
  for (const [id, at] of wd.lastHit) { if (at <= bt) continue; const e = G.byId.get(id); if (e && !same(e.side, wd.side) && targetable(e)) { best = e; bt = at; } }
  if (best) return best;
  let bd = 260; for (const e of G.U) { if (same(e.side, wd.side) || !targetable(e) || !e.vis[wd.side] || e.type === 'ship') continue; const d = d2(wd, e); if (d < bd) { bd = d; best = e; } }
  return best;
}
function applyDamage(G: Battle, t: Unit, dmg: number, a: Unit, w: Weapon, rand: boolean) {
  if (G.swarm && t.type === 'ship' && t.side === 1) return; // the core cannot be destroyed: it can only be reached
  if (!alive(t)) return;
  t.rec.taken += dmg; t.rec.part = true; a.rec.part = true; t.lastHit.set(a.id, G.t); t.lastM = w.method; t.grow.en += dmg;
  if (t.type === 'ship') {
    const before = t.hp; t.hp -= dmg;
    if (t.hp <= 0) { t.hp = 0; t.dead = true; fx(G, { k: 'boom', x: t.x, y: t.y, r: 44, ttl: 1.2 }); msg(G, `${t.name} destroyed!`); }
    else if (before >= t.max / 2 && t.hp < t.max / 2) { moraleAll(G, t.side, -RULES.moraleShip); msg(G, `${t.name} is below half strength`); }
    return;
  }
  if (t.type === 'turret') { t.hp -= dmg; if (t.hp <= 0) { t.dead = true; fx(G, { k: 'boom', x: t.x, y: t.y, r: 8, ttl: 0.6 }); credit(G, a, t, 1); } return; }
  if (t.leg) dmg *= G.legTake;
  if (t.human === 4 && t.hl >= 3 && w.area) dmg *= 0.5;
  if (t.type === 'hero' && t.human === 0 && t.hl >= 3 && !t.gritUsed && t.hp > 1 && t.hp - dmg <= 0) { t.gritUsed = true; dmg = t.hp - 1; if (G.fx) fx(G, { k: 'txt', x: t.x, y: t.y, s: 'Refused to fall', ttl: 1.4, col: '#fde68a' }); msg(G, `${t.name} refused to fall`); } // a legend reads the blow coming and rolls with it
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
    if (e === t || same(e.side, a.side) || !targetable(e) || hyp(e.x - px, e.y - py) > b + e.rad) continue;
    applyDamage(G, e, Math.max(dmg * 0.05, dmg * 0.5 - e.arm), a, x.w, true);
    if (a.abOn && a.ability === 'siege' && a.abLvl >= 2) e.slowT = 3;
  }
}
/** One shot (or swing) from a at t. Returns true on a hit. */
/** Which part a weak-point hit goes for. A pilot who disables works through the arms, then the legs, head and backpack; one who kills goes for the cockpit; anyone else, mostly the old random spots, now and then a part. '' = the old random spots. */
function aimPart(G: Battle, a: Unit, t: Unit, aim: Intent): string {
  if (aim === 'kill') return G.rng.chance(0.7) ? 'cock' : '';
  if (t.type === 'sq') { const order = aim === 'disable' ? ['arm', 'legs', 'head'] : G.rng.chance(PARTS_HIT.anyPart) ? [G.rng.pick(['arm', 'legs', 'head'])] : []; return order[0] ?? ''; }
  const left = ['armR', 'armL', 'legs', 'head', 'pack'].filter(k => !t.broke.has(k) && (k !== 'pack' || t.pods.length || t.wp.length > t.hands) && (k !== 'armL' || t.wp.length > 1));
  if (aim === 'disable') return left[0] ?? 'legs';
  return G.rng.chance(PARTS_HIT.anyPart) && left.length ? G.rng.pick(left) : '';
}
const PART_LABEL: Record<string, string> = { armR: 'RIGHT ARM', armL: 'LEFT ARM', legs: 'LEGS', head: 'MAIN CAMERA', pack: 'BACKPACK', arm: 'ARM', };
/** A hit on a part: enough of them and it breaks for the rest of the battle. Returns the label to show. */
function breakPart(G: Battle, t: Unit, part: string): string {
  if (t.type === 'sq') {
    if (!G.rng.chance(PARTS_HIT.sqBreak)) return PART_LABEL[part]; // a squad suit's part gives way now and then
    const ss = t.suits.filter(q => !q.dead && !q[part as 'arm']); const s = ss.length ? G.rng.pick(ss) : null; if (!s) return PART_LABEL[part];
    s[part as 'arm'] = true; if (part === 'legs' && !t.legsCut) { t.legsCut = true; t.speed *= PARTS_HIT.legs; }
    if (G.fx) fx(G, { k: 'txt', x: t.x, y: t.y - 4, s: `${PART_LABEL[part]} DESTROYED`, ttl: 1.2, col: '#fb923c' });
    helpless(G, t); return PART_LABEL[part];
  }
  if (t.leg) return PART_LABEL[part]; // a legend's suit holds together: the hit lands, nothing comes off
  t.phit[part] = (t.phit[part] ?? 0) + 1;
  if (t.phit[part] < PARTS_HIT.hits || t.broke.has(part)) return PART_LABEL[part];
  t.broke.add(part);
  const hands = t.wp.slice(0, t.hands);
  if (part === 'armR') { if (hands[0]) hands[0].broken = true; for (const x of hands) if (x.w.two) x.broken = true; }
  else if (part === 'armL') { if (t.hands > 2 && hands[1]) hands[1].broken = true; for (const x of hands) if (x.w.two) x.broken = true; }
  if (t.broke.has('armR') && t.broke.has('armL')) for (const x of hands) x.broken = true;
  if (part === 'legs') { t.speed *= PARTS_HIT.legs; t.boost *= PARTS_HIT.legs; }
  if (part === 'head') t.sight *= PARTS_HIT.sight;
  if (part === 'pack') { for (const x of t.wp.slice(t.hands)) x.broken = true; for (const p of t.pods) p.gone = true; }
  t.inHand = t.inHand.filter(x => !x.broken);
  if (G.fx) fx(G, { k: 'txt', x: t.x, y: t.y - 4, s: `${PART_LABEL[part]} DESTROYED`, ttl: 1.4, col: '#fb923c' });
  msg(G, `${t.name}: ${PART_LABEL[part].toLowerCase()} destroyed`);
  helpless(G, t); return PART_LABEL[part];
}
/** Nothing left to fight with: an enemy gives up, or a fanatic blows itself up; your own units pull out. */
function helpless(G: Battle, u: Unit) {
  if (u.dead || u.gone || u.surr) return;
  const can = u.type === 'hero' ? u.wp.some(x => !x.broken && x.ammo > 0) || u.pods.some(p => !p.gone) : u.suits.some(q => !q.dead && !q.arm);
  if (can) return;
  if (u.side === 0) { u.withdraw = true; msg(G, `${u.name} has nothing left to fight with and pulls out`); return; }
  if (u.fanatic) { // takes whoever is close with it
    u.blew = true; if (G.fx) fx(G, { k: 'ring', x: u.x, y: u.y, r: PARTS_HIT.blastR, col: '#f97316', ttl: 1 });
    for (const o of G.U) if (o !== u && (o.type === 'hero' || o.type === 'sq') && alive(o) && d2(o, u) < PARTS_HIT.blastR) { applyDamage(G, o, PARTS_HIT.blast, u, WEAPONS.burst, false); if (o.side === 0 && u.brokeBy && u.brokeBy !== o.ref) G.turn ??= { by: u.brokeBy, enemy: u.name, hit: o.name }; }
    msg(G, `${u.name} blew itself up rather than surrender`);
    if (u.type === 'hero') { u.hp = 0; u.dead = true; u.kia = true; } else for (const q of u.suits) q.dead = true;
    return;
  }
  u.surr = true; u.gone = true; u.chase = null;
  if (G.fx) fx(G, { k: 'txt', x: u.x, y: u.y, s: 'SURRENDERED', ttl: 2, col: '#e2e8f0' });
  msg(G, `${u.name} surrendered`);
}
export interface HL { t: number; ev: string; enemy?: string; weapon?: string; mate?: string }
/** Write down one of the main character's moments: at most 8 a battle, 2 of a kind, 6 s apart. */
function moment(G: Battle, u: Unit, ev: string, x: Omit<HL, 't' | 'ev'> = {}) {
  if (!u.star || G.hl.length >= 8) return;
  const same = G.hl.filter(h => h.ev === ev); if (same.length >= 2 || (same.length && G.t - same[same.length - 1].t < 6)) return;
  G.hl.push({ t: Math.round(G.t), ev, ...x });
}
export function shoot(G: Battle, a: Unit, x: WInst, t0: Unit, opt: { weak?: boolean; bonus?: number; mult?: number; from?: { x: number; y: number }; refl?: boolean } = {}): boolean {
  const w = x.w; let t = t0; const src = opt.from ?? a; // a remote pod fires from where it is
  // A guard standing between the shooter and the unit it protects takes the shot. With the shield up it is blocked outright.
  if (G.guards && !w.melee && !w.blast && !same(t.side, a.side)) {
    const g = coverOf(G, a, t);
    if (g) { moment(G, g, 'ally_save', { mate: t.name, enemy: a.name });
      t = g; g.rec.guarded = (g.rec.guarded ?? 0) + w.dmg * x.dmg * (opt.mult || 1); // fire drawn away from the unit it protects
      if (g.shieldHp > 0) {
        const raw = w.dmg * x.dmg * (opt.mult || 1), dmg = Math.max(raw * RULES.minDmg, raw - Math.max(0, g.arm + 3 - (w.ap || 0)));
        g.underT = 0; a.rec.dmg[w.method] += dmg; if (w.lock) a.rec.lock = (a.rec.lock ?? 0) + dmg; a.rec.total += dmg; a.rec.hits++; a.grow.sh += dmg;
        if (G.rng.chance(0.25)) fx(G, { k: 'txt', x: g.x, y: g.y, s: 'BLOCK', ttl: 0.8, col: '#7dd3fc' });
        soak(G, g, dmg, a, w); return true;
      }
    }
  }
  const p = curve(attScore(G, a, x, t) + (opt.bonus || 0) - defScore(G, t, a, w, src));
  t.underT = 0; if (t.type === 'ship') t.att.set(a.id, G.t);
  if (t.type === 'hero') t.rec.shotAt++;
  const untouched = t.evade > 0 && a.type === 'sq' && t.focus > t.maxF * t.evade; // bought between runs: squads cannot hit this pilot while their Focus holds
  const field = !w.melee && G.rsOn > 0 && G.U.some(f => f.rsT > 0 && same(f.side, t.side) && targetable(f) && d2(f, t) < RESONANCE.rad); // a resonance field turns every ranged shot aside
  const hit = G.rng.next() < p && !untouched && !field, base = w.dmg * x.dmg * (opt.mult || 1) * (a.abOn && a.ability === 'siege' ? 1.5 : 1) * (a.limT > 0 ? (w.melee ? LIMITER.melee : LIMITER.shot) : 1) * (a.sw && G.swarm && t.type !== 'ship' && !t.sw ? INFECT.dmg : 1);
  if (G.fx && (w.rof <= 3 || G.rng.next() < 0.3)) {
    const j = hit ? 0 : 10;
    fx(G, { k: w.melee ? 'slash' : 'shot', x: src.x, y: src.y, x2: t.x + (G.rng.next() - 0.5) * j * 2, y2: t.y + (G.rng.next() - 0.5) * j * 2, ttl: w.melee ? 0.25 : 0.16, col: w.col });
  }
  if (!hit) {
    t.grow.re += base * 0.5; // avoiding fire is what teaches Reaction
    if (G.fx && t.type === 'hero' && (w.rof <= 3 || G.rng.chance(0.3))) fx(G, { k: 'dodge', x: t.x, y: t.y, x2: src.x, y2: src.y, r: t.id, s: HUMAN.dodge[t.human], col: w.col, ttl: 0.45 }); // shown: the suit gets out of the line, in its pilot's way
    if (t.type === 'hero') {
      t.focus = Math.max(0, t.focus - (RULES.dodgeCost / Math.max(1, w.rof)) * (t.human === 1 ? TYPE.boostFocus[t.hl - 1] : 1)); t.rec.dodged++;
      // Tailor-made blade: a dodged melee swing is answered with a counter-strike.
      const m = t.wp.find(q => q.w.melee);
      if (w.melee && m && (t.tri.melee || 0) >= 2 && t.counterT <= 0 && t.state === 'idle') { t.counterT = 1.5; shoot(G, t, m, a, { bonus: 2 }); }
    }
    if (w.blast) { applyDamage(G, t, Math.max(base * 0.05, base * (t.type === 'hero' ? 0.25 : 0.5) - t.arm), a, w, true); splash(G, a, x, t, t.x + G.rng.range(-8, 8), t.y + G.rng.range(-8, 8), base); }
    return false;
  }
  if (t.leg?.id === 'mirror' && w.beam && !w.melee && !opt.refl && G.rng.chance(t.leg.t > 0 ? 1 : 0.5)) { // mirror armour: the beam goes back where it came from
    if (G.fx) { fx(G, { k: 'trail', x: t.x, y: t.y, x2: src.x, y2: src.y, ttl: 0.4, col: '#fde047' }); fx(G, { k: 'block', x: t.x, y: t.y, x2: src.x, y2: src.y, r: t.id, s: 'Reflected', col: '#fde047', ttl: 0.4 }); }
    if (targetable(a) && a.type !== 'ship') shoot(G, t, x, a, { refl: true }); return false;
  }
  if (w.melee && t.type === 'hero' && t.hand === 'm' && t.handT <= 0 && !same(a.side, t.side) && G.rng.next() < curve((t.st.me - a.st.me) / 2 + 2) * PARRY) { // a blade in hand turns a blow aside
    if (G.fx) fx(G, { k: 'block', x: t.x, y: t.y, x2: a.x, y2: a.y, r: t.id, s: 'Parried', col: '#fde68a', ttl: 0.4 }); return false;
  }
  const raising = t.leg?.move === 'raiser' && t.leg.t > 0; // the twin drive at full burst: every hit finds only light
  if (t.type === 'hero' && ((t.human >= 5 && t.qT <= 0) || raising) && !same(t.side, a.side) && targetable(t)) { // a True Innovator is not where the shot lands
    if (!raising) t.qT = QUANTUM.cd[t.hl - 1]; const dx = t.x - src.x, dy = t.y - src.y, d = hyp(dx, dy) || 1, side = G.rng.chance(0.5) ? 1 : -1;
    const nx = clamp(t.x + (-dy / d) * side * QUANTUM.dist, 8, W - 8), ny = clamp(t.y + (dx / d) * side * QUANTUM.dist, 8, H - 8);
    if (G.fx) fx(G, { k: 'quantum', x: t.x, y: t.y, x2: nx, y2: ny, r: t.id, s: HUMAN.dodge[5], col: '#86efac', ttl: 0.7 });
    t.x = t.tx = t.ax = nx; t.y = t.ty = t.ay = ny; t.rec.dodged++; return false;
  }
  if (G.swarm && w.melee) { // assimilation: the swarm gets in by touch, and touching it is how you catch it
    if (a.sw && !same(t.side, a.side) && (t.type === 'sq' || t.type === 'hero') && !t.sw) { const guarded = t.shield && t.shieldHp > 0 && (t.shieldAll || flankOf(a, t) === 0); if (!guarded) t.inf = Math.min(100, t.inf + (t.type === 'hero' ? INFECT.hit * infRes(t) : INFECT.sqHit)); }
    else if (t.sw && !a.sw && (a.type === 'sq' || a.type === 'hero')) a.inf = Math.min(100, a.inf + INFECT.melee * infRes(a));
  }
  const unit = t.type === 'sq' || t.type === 'hero', fl = unit ? flankOf(src, t) : 0;
  if (a.burstT > 0 && a.hl >= 3 && unit) t.jamT = Math.max(t.jamT, 2); // the non-lethal style: hits go for the weapons
  if (w.snare && unit && t.type === 'hero') t.snT = Math.max(t.snT, w.snare); else if (w.snare && unit) t.slowT = Math.max(t.slowT, 3);
  let mult = t.type === 'sq' ? RULES.flank[fl] : 1, arm = t.arm - (w.ap || 0); // flanking bonus is a squad-layer rule
  if (t.type === 'sq' && fl > 0) { t.flankT = 1; t.flankL = Math.max(t.flankL, fl); }
  if (t.shield && (t.shieldAll || fl === 0)) arm += 3;
  if (t.abOn && t.ability === 'siege') arm += 4;
  let weak = false;
  if (a.type === 'hero' && unit) {
    a.shots++;
    const sig = w.method === 'rifle' && (a.tri.rifle || 0) >= 2 && a.shots % 4 === 0;
    const wa = (w.melee ? a.st.me : a.st.sh) + w.prec + x.prec + (!w.melee && a.traits.includes('Marksman') ? 1 : 0);
    if (opt.weak || sig || (a.leg?.move === 'insight' && a.leg.t > 0) || G.rng.next() < (curve(wa - (t.tier * 2 + t.st.re / 2)) + (a.human === 4 ? TYPE.weak[a.hl - 1] : 0) + (a.tal?.weak ?? 0) + (a.trt?.has('sensors') ? 0.05 : 0)) * (t.human === 5 && t.hl >= 2 ? 0.5 : 1)) {
      weak = true; if (!w.melee && hyp(t.x - src.x, t.y - src.y) > 180) moment(G, a, 'snipe_hit', { enemy: t.name, weapon: w.n });
      const r = G.rng.next(); let lab: string;
      const aim = a.type === 'hero' || a.type === 'sq' ? a.intent : 'any', part = t.type === 'hero' || t.type === 'sq' ? aimPart(G, a, t, aim) : '';
      if (part === 'cock') { mult *= PARTS_HIT.cock; lab = 'COCKPIT'; if (t.type === 'hero' && G.rng.chance(PARTS_HIT.hurt)) t.injured = true; }
      else if (part) { mult *= 1.3; t.brokeBy = a.ref; if (a.defuse) t.fanatic = false; lab = breakPart(G, t, part); if (t.type === 'hero') moment(G, a, 'disarm_cut', { enemy: t.name, weapon: x.w.n }); }
      else if (r < 0.15 && a.rank >= 4 && !opt.weak) { mult *= 2; lab = 'GENERATOR'; if (G.rng.chance(0.4)) t.stunT = 2; }
      else if (r < 0.5) { mult *= 1.5; arm /= 2; lab = 'JOINT'; t.slowT = 6; }
      else if (r < 0.75) { mult *= 1.3; lab = 'HEAD'; t.headT = 10; }
      else { mult *= 1.5; lab = 'THRUSTER'; t.backT = 10; }
      fx(G, { k: 'txt', x: t.x, y: t.y, s: lab, ttl: 1, col: '#fde047' });
    }
  }
  if (a.human === 3 && src !== a) mult *= TYPE.podDmg[a.hl - 1]; // an Awakened pilot's pods
  if (a.trt) { if (w.melee && a.trt.has('edge')) mult *= 1.25; if ((w.id === 'snp' || w.id === 'lbc' || w.id === 'art') && a.trt.has('barrel')) mult *= 1.25; if (w.beam && a.trt.has('capacitor')) mult *= 1.15; }
  if (w.beam && t.trt?.has('coating')) mult *= 0.8;
  if (w.near) mult *= Math.max(FAR_SHOT, 1 - (1 - FAR_SHOT) * Math.max(0, (hyp(t.x - src.x, t.y - src.y) - t.rad - w.near) / (w.rng - w.near))); // pellets spread
  if (w.maim && unit && G.rng.chance(w.maim)) { // a whip curls round an arm and burns through it
    const arm0 = t.type === 'sq' ? 'arm' : !t.broke.has('armR') ? 'armR' : !t.broke.has('armL') && t.wp.length > 1 ? 'armL' : '';
    if (arm0) { t.brokeBy = a.ref; if (a.defuse) t.fanatic = false; if (t.type === 'hero' && !t.leg) t.phit[arm0] = PARTS_HIT.hits; breakPart(G, t, arm0); }
  }
  const dmg = Math.max(base * RULES.minDmg, base * mult - Math.max(0, arm));
  a.rec.dmg[w.method] += dmg; if (w.lock) a.rec.lock = (a.rec.lock ?? 0) + dmg; a.rec.total += dmg; a.rec.hits++; if (fl > 0) a.rec.flank += dmg; if (weak) a.rec.weak++;
  a.grow[w.melee ? 'me' : 'sh'] += dmg; if (fl > 0) a.grow.pi += dmg * 0.5;
  if (unit) a.rec.assistXP += dmg * RULES.dmgXP; // damage dealt counts, not only the last hit
  if (G.arena && G.fx && t.type === 'hero') { fx(G, { k: 'spark', x: t.x, y: t.y, r: weak ? 11 : 6, col: weak ? '#fde047' : w.col, ttl: 0.3 }); fx(G, { k: 'num', x: t.x + G.rng.range(-6, 6), y: t.y, s: String(Math.round(dmg * (t.leg ? G.legTake : 1))), col: weak ? '#fde047' : '#f8fafc', ttl: 0.9 }); }
  if (t.shieldHp > 0 && (t.shieldAll || fl === 0) && !weak) soak(G, t, dmg, a, w); else applyDamage(G, t, dmg, a, w, false); // a shield takes frontal hits first; a weak-point hit goes past it
  if (w.blast) splash(G, a, x, t, t.x, t.y, base);
  return true;
}

/* ---------- firing ---------- */
/** Squads cannot shoot straight through a friendly squad standing in the way (a shooter on a hill fires over units below). */
export function friendBlocks(G: Battle, a: Unit, x: number, y: number, t: Unit): boolean {
  const dx = t.x - x, dy = t.y - y, l2 = dx * dx + dy * dy; if (l2 < 400) return false;
  const high = onHill(G.terr, x, y);
  for (const o of G.U) {
    if (o === a || !same(o.side, a.side) || o.type !== 'sq' || !targetable(o) || (high && !onHill(G.terr, o.x, o.y))) continue;
    const s = ((o.x - x) * dx + (o.y - y) * dy) / l2;
    if (s > 0.12 && s < 0.92 && Math.abs((o.x - x) * dy - (o.y - y) * dx) / Math.sqrt(l2) < 6) return true;
  }
  return false;
}
export function inRange(G: Battle, a: Unit, x: WInst, t: Unit, ed: number): boolean {
  const w = x.w;
  if (w.melee) return ed <= w.rng;
  let r = w.rng;
  if (onHill(G.terr, a.x, a.y) && !onHill(G.terr, t.x, t.y)) r *= 1.2;
  if (a.abT > 0 && a.ability === 'overwatch') r *= 1.5;
  return ed <= r && ed >= (w.min || 0) && (!!w.indirect || (!losBlocked(G.terr, a.x, a.y, t.x, t.y) && !(a.type === 'sq' && friendBlocks(G, a, a.x, a.y, t))));
}
const canHit = (G: Battle, a: Unit, t: Unit) => { const ed = effD(a, t); return a.wp.some(x => x.ammo > 0 && inRange(G, a, x, t, ed)); };
function pickTarget(G: Battle, a: Unit): Unit | null {
  const ok = (t: Unit | null): t is Unit => !!t && targetable(t) && t.vis[a.side] && !same(t.side, a.side) && canHit(G, a, t);
  if (ok(a.target)) return (a.fireT = a.target);
  if (ok(a.fireT)) return a.fireT;
  if (a.scanT > G.t) return null;
  a.scanT = G.t + 0.3;
  let best: Unit | null = null, bs = 1e9;
  for (const e of G.U) {
    if (same(e.side, a.side) || !targetable(e) || !e.vis[a.side] || (e.type === 'turret' && !e.awake) || !canHit(G, a, e)) continue;
    let s = effD(a, e);
    if (a.type === 'hero' && e.type === 'hero') s -= a.grudge.includes(e.ref) ? 400 : 50;
    if (e.type === 'ship') s += 30;
    if (s < bs) { bs = s; best = e; }
  }
  return (a.fireT = best);
}
function engagedBy(G: Battle, a: Unit): boolean {
  for (const e of G.U) if (!same(e.side, a.side) && active(e) && (e.type === 'sq' || e.type === 'hero') && effD(a, e) <= 6 && e.wp.some(x => x.w.melee)) return true;
  return false;
}
/** How many targets a unit's lock-on weapons work on at once: half the pilot's Reaction rounded up, plus what the frame adds. */
export const locks = (a: Unit) => (a.type === 'hero' ? Math.min(RULES.lockMax, Math.floor((Math.floor(a.st.re) + 1) / 2) + a.lockB) + (a.odT > 0 ? odOf(a.gen).locks : 0) : 1);
/** Nearest visible enemies a lock-on weapon can reach, the unit's own target first. */
function lockTargets(G: Battle, a: Unit, x: WInst, n: number): Unit[] {
  const out: [number, Unit][] = [];
  for (const e of G.U) { if (same(e.side, a.side) || e.type === 'ship' || !targetable(e) || !e.vis[a.side] || (e.type === 'turret' && !e.awake)) continue; const ed = effD(a, e); if (inRange(G, a, x, e, ed)) out.push([e === a.target ? -1 : ed, e]); }
  return out.sort((p, q) => p[0] - q[0]).slice(0, n).map(p => p[1]);
}
/**
 * A lock-on weapon fires: its salvo is shared out between every locked target, at least one shot each.
 * Every lock after the first costs Focus, and the weapon never takes Focus below a set share of the pilot's pool, so a tired pilot holds fewer locks.
 */
function fireLock(G: Battle, a: Unit, x: WInst) {
  const w = x.w; if (x.broken || x.ammo <= 0 || (a.jamT > 0 && x === a.wp[0])) return;
  x.carry = Math.min(1, x.carry + w.rof * (a.hot ? 0.5 : 1) * odRof(a) * (a.trt?.has('feed') && !w.melee && !w.beam ? 1.2 : 1) * DT); if (x.carry < 1) return;
  const ts = lockTargets(G, a, x, locks(a)); if (!ts.length) return;
  let n = ts.length;
  if (w.focus) { const cost = w.focus * (a.lockB > 0 ? RULES.lockFrame : 1); n = Math.max(1, Math.min(n, 1 + Math.floor(Math.max(0, a.focus - a.maxF * RULES.lockKeep) / cost))); a.focus -= (n - 1) * cost; } // a Multi-lock frame's own lock computer halves the strain
  x.carry -= 1; if (!w.spend) x.ammo--; a.heat += w.heat * hx(a); a.firedT = 5; a.locked = ts.slice(0, n); a.lockT = G.t;
  if (!w.pods) { for (let i = 0, m = Math.max(w.salvo || 1, n); i < m; i++) { const t = ts[i % n]; if (targetable(t)) shoot(G, a, x, t); } return; }
  if (a.podOffT > 0) return; // pods held back: they circle the suit and do not fire
  // Remote pods: each fires from where it is, at the target it was sent to.
  const mine = a.pods.filter(p => p.w === w.id && !p.gone); if (!mine.length) return;
  if (w.volley && (x.volT ?? 0) <= 0 && targetable(ts[0])) { // every pod at once, at one target
    x.volT = w.volley; for (const p of mine) shoot(G, a, x, ts[0], { from: p, mult: 2 });
    if (G.fx) fx(G, { k: 'txt', x: ts[0].x, y: ts[0].y, s: 'VOLLEY', ttl: 1, col: w.col }); return;
  }
  for (let i = 0; i < n; i++) {
    const t = ts[i]; if (!targetable(t)) continue;
    const p = BLADE_POD.has(w.id) ? [...mine].sort((q, r) => (q.t === t ? 0 : 1) - (r.t === t ? 0 : 1) || (q.owe ?? 0) - (r.owe ?? 0))[0] : mine.find(q => q.t === t) ?? mine[i % mine.length]; // blades share the blows out
    if (w.spend) { if (x.ammo <= 0) break; x.ammo--; p.gone = true; }
    if (BLADE_POD.has(w.id)) { p.t = t; p.owe = Math.min(4, (p.owe ?? 0) + 1); continue; } // the blow lands when the blade passes through
    shoot(G, a, x, t, { from: p });
  }
}
/** How far from its target a pod works: blades close in, guns stand off. */
/** Blade pods (blade drones, sword pods) slash through their target in passes instead of shooting from beside it. */
export const BLADE_POD = new Set(['fang', 'sword']);
const podReach = (w: Weapon) => (w.id === 'fang' || w.id === 'sword' || w.id === 'burst' ? 9 : w.id === 'wire' ? 14 : 34);
/**
 * Pods fly: round the suit while it has nothing locked, and out to their targets while it does, where they spread round the target's sides and back.
 * Their shots come from there, so they pass a front shield and, against squads, count as flank fire.
 */
function podTick(G: Battle, h: Unit) {
  const live = h.pods.filter(p => !p.gone), busy = G.t - h.lockT < 2.5 && h.state === 'idle' && h.finT <= 0 && h.podOffT <= 0;
  const byW = new Map<string, Pod[]>(); for (const p of live) { const l = byW.get(p.w) ?? []; l.push(p); byW.set(p.w, l); }
  for (const x of h.wp) if (x.volT && x.volT > 0) x.volT -= DT;
  for (const [wid, ps] of byW) {
    const w = WEAPONS[wid], ts = busy ? h.locked.filter(t => targetable(t) && d2(t, h) <= w.rng + 20) : [];
    if (BLADE_POD.has(wid) && h.podOffT <= 0) for (const p of ps) if ((p.owe ?? 0) > 0 && p.t && targetable(p.t) && d2(p.t, h) <= w.rng + 60 && !ts.includes(p.t)) ts.push(p.t); // a blade with a blow to deliver goes, whatever the suit is doing
    ps.forEach((p, i) => {
      let gx: number, gy: number;
      if (ts.length && BLADE_POD.has(wid)) { // slash through the target, swing wide, come back from another angle
        const t = (p.t && ts.includes(p.t) ? p.t : ts[i % ts.length]); p.t = t;
        if (p.pa === undefined) { p.pa = Math.atan2(p.y - t.y, p.x - t.x); p.ps = -1; }
        const R = (16 + (i % 3) * 3) * (p.ps === 1 ? 1.4 : 1); gx = t.x + Math.cos(p.pa) * R * p.ps!; gy = t.y + Math.sin(p.pa) * R * p.ps!;
        const tx = gx - p.x, ty = gy - p.y, dd = hyp(tx, ty), sp = Math.min(dd, (BLADE.speed + (i % 2) * 40) * DT);
        if (dd > 0.01) { p.x += (tx / dd) * sp; p.y += (ty / dd) * sp; p.dir = Math.atan2(ty, tx); }
        if ((p.owe ?? 0) > 0 && hyp(p.x - t.x, p.y - t.y) < BLADE.hit && targetable(t)) { // passing through: the blows it owes land now
          const x = h.wp.find(q => q.w.id === wid); if (x) while ((p.owe ?? 0) > 0) { p.owe!--; shoot(G, h, x, t, { from: p }); }
          if (G.fx) fx(G, { k: 'trail', x: p.x - Math.cos(p.dir ?? 0) * 14, y: p.y - Math.sin(p.dir ?? 0) * 14, x2: p.x + Math.cos(p.dir ?? 0) * 10, y2: p.y + Math.sin(p.dir ?? 0) * 10, ttl: 0.25, col: w.col });
        }
        if (dd < 2.5) { if (p.ps === 1) p.ps = -1; else { p.ps = 1; p.pa += (i % 2 ? 1 : -1) * (BLADE.turn + Math.sin(G.t + i) * 0.4); } } // lined up: slash through; out the far side: swing round to a new angle
        return;
      }
      if (ts.length) {
        const t = ts[i % ts.length], k = Math.floor(i / ts.length), per = Math.ceil(ps.length / ts.length);
        const face = Math.atan2(t.fy, t.fx), ang = face + Math.PI * (0.55 + (0.9 * (k + 0.5)) / per) * (i % 2 ? 1 : -1) + Math.sin(G.t * 1.3 + i) * 0.25; // sides and back, never straight in front
        p.t = t; gx = t.x + Math.cos(ang) * podReach(w); gy = t.y + Math.sin(ang) * podReach(w);
      } else {
        const r = h.finT > 0 ? 8 : 15 + (i % 2) * 5, ang = G.t * (h.finT > 0 ? 3 : 1.6) + (i * 2 * Math.PI) / ps.length;
        p.t = null; p.pa = undefined; if (!ts.length) p.owe = 0; gx = h.x + Math.cos(ang) * r; gy = h.y + Math.sin(ang) * r;
      }
      const dx = gx - p.x, dy = gy - p.y, d = hyp(dx, dy), st = Math.min(d, 150 * DT);
      if (d > 0.01) { p.x += (dx / d) * st; p.y += (dy / d) * st; p.dir = Math.atan2(dy, dx); }
    });
  }
}
/** Fin pods: when the suit is hit hard they close round it into a barrier that takes the shots from every side for a while. */
function finTick(G: Battle, h: Unit) {
  if (h.finT > 0) {
    if ((h.finT -= DT) <= 0 || h.shieldHp <= 0) { h.finT = 0; h.shield = false; h.shieldAll = false; h.shieldHp = 0; h.shieldMax = 0; h.finCd = FIN.cd; }
    return;
  }
  if (h.finCd <= 0 && h.underT < 0.3 && h.hp < h.max * FIN.at && targetable(h)) {
    h.finT = FIN.t; h.shield = true; h.shieldAll = true; h.shieldHp = h.shieldMax = FIN.hp;
    if (G.fx) fx(G, { k: 'txt', x: h.x, y: h.y, s: 'FIN BARRIER', ttl: 1.2, col: '#f0abfc' });
  }
}
/** Where a MAP shell does the most: the enemy unit with the most enemies round it, within reach. */
function mapAim(G: Battle, u: Unit): { x: number; y: number; hit: number; fr: number } | null {
  let best: { x: number; y: number; hit: number; fr: number } | null = null;
  for (const e of G.U) {
    if (same(e.side, u.side) || (e.type !== 'sq' && e.type !== 'hero') || !targetable(e) || !e.vis[u.side] || d2(e, u) > MAP.range) continue;
    let hit = 0, fr = 0; for (const o of G.U) { if ((o.type !== 'sq' && o.type !== 'hero') || !alive(o) || d2(o, e) > MAP.rad) continue; if (same(o.side, u.side)) fr++; else hit++; }
    if (!best || hit - 2 * fr > best.hit - 2 * best.fr) best = { x: e.x, y: e.y, hit, fr };
  }
  return best;
}
/** MAP launcher (Gen 8): one shell over the thickest group of enemies. `min`: fire only when it would catch this many enemy units. */
export function useMap(G: Battle, u: Unit, min = 1): boolean {
  if (u.wide !== 'map' || u.wideN <= 0 || u.wideCd > 0 || !targetable(u) || u.state !== 'idle' || u.stunT > 0) return false;
  const aim = mapAim(G, u); if (!aim || aim.hit < min || aim.hit - 2 * aim.fr <= 0) return false;
  const shell = { ...WEAPONS.bazooka, n: 'MAP launcher', method: 'artillery' as Method, area: true };
  for (const e of G.U) {
    if ((e.type !== 'sq' && e.type !== 'hero') || !alive(e) || d2(e, { x: aim.x, y: aim.y } as Unit) > MAP.rad) continue;
    if (same(e.side, u.side)) { applyDamage(G, e, e.max * MAP.friend, u, shell, false); continue; }
    if (e.type === 'sq') { for (let i = 0, n = nAlive(e); i < n && alive(e); i++) applyDamage(G, e, MAP.dmg, u, shell, false); } else applyDamage(G, e, MAP.dmg, u, shell, false);
  }
  u.wideN--; u.wideCd = MAP.cd; u.firedT = 5; msg(G, `${u.name} fires the MAP launcher`);
  if (G.fx) { fx(G, { k: 'boom', x: aim.x, y: aim.y, r: MAP.rad, ttl: 1.2 }); fx(G, { k: 'txt', x: aim.x, y: aim.y, s: 'MAP', ttl: 1.4, col: '#fde047' }); }
  return true;
}
/** Satellite cannon (Gen 9): once a battle. Start the charge; the suit stands still and fires when it is done. `min`: only when the line crosses this many enemy suits. */
export function useSat(G: Battle, u: Unit, min = 1): boolean {
  if (u.wide !== 'sat' || u.wideN <= 0 || u.wideCd > 0 || u.satT > 0 || !targetable(u) || u.state !== 'idle' || u.stunT > 0) return false;
  const aim = beamAim(G, u, SAT.range, SAT.width); if (!aim || aim.hit < min || aim.score <= 0) return false;
  u.wideN--; u.satT = SAT.charge; u.satAng = aim.ang; msg(G, `${u.name} is charging the satellite cannon`);
  if (G.fx) fx(G, { k: 'txt', x: u.x, y: u.y, s: 'CHARGING', ttl: 1.4, col: '#e0f2fe' });
  return true;
}
function satFire(G: Battle, u: Unit) {
  if (!targetable(u)) return;
  const aim = beamAim(G, u, SAT.range, SAT.width), ang = aim && aim.score > 0 ? aim.ang : u.satAng; // it re-aims at the last moment
  beamFireAt(G, u, { dmg: SAT.dmg, range: SAT.range, width: SAT.width }, ang, SAT.friend, 'Satellite cannon');
  u.firedT = 5; msg(G, `${u.name} fires the satellite cannon`);
}
function fire(G: Battle, a: Unit) {
  if (!targetable(a) || a.routing || a.stunT > 0 || (a.silT > 0 && !a.leg) || (a.type === 'turret' && !a.awake) || (a.abOn && a.ability === 'transform')) return;
  const unit = a.type === 'sq' || a.type === 'hero';
  if (unit) a.engaged = engagedBy(G, a);
  if (a.type === 'ship') { shipGuns(G, a); return; }
  if (a.passT > 0) return; // the strikes of a dash-through are dealt in pass()
  if (a.satT > 0) return; // all power to the satellite cannon
  if (a.type === 'hero') for (const x of a.wp) if (x.w.lock) fireLock(G, a, x); // lock-on weapons pick their own targets
  const t = pickTarget(G, a); if (!t) return;
  const ed = effD(a, t), n = a.type === 'sq' ? a.suits.filter(q => !q.dead && !q.arm).length : 1; // a squad suit with its arm shot off no longer fires
  if (a.type === 'hero') pickHands(G, a, t, ed);
  const melee = a.wp.some((x, i) => x.w.melee && ed <= x.w.rng && (a.type !== 'hero' || i >= a.hands || a.inHand.includes(x)));

  for (const [wi0, x] of a.wp.entries()) {
    const w = x.w; if (x.broken) continue; // its arm or backpack is gone
    if (w.lock && a.type === 'hero') continue;
    if (a.type === 'hero' && wi0 < a.hands && (a.handT > 0 || !a.inHand.includes(x))) continue; // only what is in hand
    if (a.jamT > 0 && x === a.wp[0]) continue; // main weapon jammed by a support squad
    if (melee ? !w.melee : w.melee || !inRange(G, a, x, t, ed)) continue;
    if ((w.still && a.moving) || x.ammo <= 0) continue;
    x.carry += n * w.rof * (a.hot ? 0.5 : 1) * odRof(a) * DT;
    let k = 0;
    while (x.carry >= 1 && k < 25 && x.ammo > 0) {
      x.carry--; k++; x.ammo--;
      for (let i = 0, m = w.cleave && t.type === 'sq' ? w.cleave : w.salvo || 1; i < m && targetable(t); i++) shoot(G, a, x, t); // a great sword cuts through several suits of a squad
      if (w.pierce) pierce(G, a, x, t);
      if (w.split) { // the second barrel looks for a target of its own
        let o: Unit | null = null, od = 1e9; for (const e of G.U) if (e !== t && !same(e.side, a.side) && (e.type === 'sq' || e.type === 'hero') && targetable(e) && e.vis[a.side]) { const q = effD(a, e); if (q < od && inRange(G, a, x, e, q)) { od = q; o = e; } }
        if (o) shoot(G, a, x, o); else if (targetable(t)) shoot(G, a, x, t, { mult: 0.5 });
      }
      a.heat += (w.heat / n) * hx(a);
      if (!targetable(t)) break;
    }
    if (k) a.firedT = 5;
  }
  if (!a.moving && unit) { const dx = t.x - a.x, dy = t.y - a.y, d = hyp(dx, dy) || 1; a.tfx = dx / d; a.tfy = dy / d; }
}
/**
 * What an ace holds, picked for the moment: a blade when something is within reach of one (the best it carries); otherwise a
 * two-handed gun (sniper rifle, long beam cannon, artillery) when the target is far or heavily armoured; otherwise both one-handed
 * guns at once. Changing takes `HANDS.swap` s, a two-handed blade `HANDS.heavy`.
 */
function pickHands(G: Battle, a: Unit, t: Unit, ed: number) {
  const H = a.wp.slice(0, a.hands).filter(x => !x.broken), blades = H.filter(x => x.w.melee), guns = H.filter(x => !x.w.melee && x.ammo > 0);
  const at = blades.filter(x => ed <= x.w.rng), blade = (at.length ? at : blades).sort((p, q) => q.w.dmg * q.dmg * q.w.rof * (q.w.cleave && t.type === 'sq' ? q.w.cleave : 1) - p.w.dmg * p.dmg * p.w.rof * (p.w.cleave && t.type === 'sq' ? p.w.cleave : 1))[0];
  const grip = !!a.trt?.has('grip'); // a heavy grip holds a two-handed weapon in one hand
  const one = guns.filter(x => (grip || !x.w.two) && inRange(G, a, x, t, ed)), two = grip ? undefined : guns.filter(x => x.w.two && inRange(G, a, x, t, ed)).sort((p, q) => q.w.rng - p.w.rng)[0];
  let want: Unit['hand'], set: WInst[];
  const threat = t.type === 'sq' ? t.role === 'melee' : t.hand === 'm' || t.style === 'duelist' || t.style === 'raider';
  const reach = blade ? blade.w.rng + (a.style === 'shooter' && threat ? KITE.caught : a.hand === 'm' ? 12 : 6) : 0; // a shooter keeps its guns while it can stay ahead; the knife comes up only once the blade is on it
  if (blade && ed <= reach && (a.style !== 'shooter' || threat || !guns.length)) { want = 'm'; set = grip || !blade.w.two ? [blade, ...one.slice(0, grip || !blade.w.two ? 1 : 0)].slice(0, grip ? 2 : 1) : [blade]; }
  else if (two && (!one.length || ed > two.w.rng * 0.55 || t.arm >= 8 || t.type === 'ship')) { want = 't'; set = [two]; }
  else { want = 'r'; set = (one.length ? one : guns.filter(x => !x.w.two)).slice(0, 2); }
  const same = a.inHand.length === set.length && set.every(x => a.inHand.includes(x));
  if (!same) {
    const was = a.inHand.length > 0; a.inHand = set; a.hand = want;
    if (was) { a.handT = (set.some(x => x.w.two && x.w.melee) ? HANDS.heavy : HANDS.swap) / (a.trt?.has('quick') ? 3 : 1); if (G.fx && a.side !== 2) fx(G, { k: 'txt', x: a.x, y: a.y, s: set.map(x => x.w.n).join(' + '), ttl: 0.9, col: '#cbd5e1' }); }
  }
}
/** A piercing beam goes on past its target and hits every enemy along the line, out to the weapon's range. */
export function pierce(G: Battle, a: Unit, x: WInst, t: Unit) {
  const dx = t.x - a.x, dy = t.y - a.y, d = hyp(dx, dy) || 1, ux = dx / d, uy = dy / d;
  for (const e of G.U) {
    if (e === t || same(e.side, a.side) || (e.type !== 'sq' && e.type !== 'hero') || !targetable(e)) continue;
    const rx = e.x - a.x, ry = e.y - a.y, along = rx * ux + ry * uy, off = Math.abs(rx * uy - ry * ux);
    if (along > 0 && along <= x.w.rng && off <= (x.w.pierce ?? 0) + e.rad) shoot(G, a, x, e);
  }
  if (G.fx) fx(G, { k: 'trail', x: a.x, y: a.y, x2: a.x + ux * x.w.rng, y2: a.y + uy * x.w.rng, ttl: 0.5, col: x.w.col });
}
function shipGuns(G: Battle, s: Unit) {
  let near: Unit | null = null, nd = 1e9, far: Unit | null = null;
  for (const e of G.U) {
    if (same(e.side, s.side) || !targetable(e) || !e.vis[s.side] || e.type === 'ship') continue;
    const d = effD(s, e);
    if (d <= s.wp[0].w.rng && d < nd) { nd = d; near = e; }
    if (!far && e.type === 'sq' && d >= SHIP.cannon.min! && d <= SHIP.cannon.rng) far = e;
  }
  const aa = s.wp[0], can = s.wp[1];
  if (near) { aa.carry += 4 * SHIP.aa.rof * DT; let k = 0; while (aa.carry >= 1 && k < 30 && targetable(near)) { aa.carry--; k++; shoot(G, s, aa, near); } }
  s.canT -= DT;
  if (s.canT <= 0 && far) { shoot(G, s, can, far); if (targetable(far)) shoot(G, s, can, far); s.canT = 6; }
}

/* ---------- the mothership: it moves, slowly, and fires its main cannon ---------- */
/** Send a mothership somewhere. It keeps to the field and does not stop under fire. */
export function moveShip(G: Battle, s: Unit, x: number, y: number) { if (s.type !== 'ship' || !s.speed || G.swarm && s.side === 1) return; s.tx = clamp(x, 40, W - 40); s.ty = clamp(y, 40, H - 40); }
function steer(G: Battle, s: Unit) {
  if (s.hp <= 0 || !s.speed) return;
  if (s.bmCd > 0) s.bmCd -= DT;
  if (s.bmCharge) {
    s.bmCharge.t -= DT;
    if (s.bmCharge.t <= 0) {
      const { ang } = s.bmCharge; s.bmCharge = null;
      if (s.beam) {
        beamFireAt(G, s, s.beam, ang, SHIP_RULES.friend, 'Main cannon');
        s.bmCd = s.beam.cd; msg(G, `${s.side ? 'The enemy mothership' : 'Your mothership'} fires its main cannon`);
      }
    }
  }
  if (s.ai && (s.aiT -= DT) <= 0) { // an AI ship: fires its cannon when worth it; the enemy's also keeps a little way behind its own army
    s.aiT = 1; chargeBeam(G, s, SHIP_RULES.aiMin);
    if (s.side === 1 && !G.swarm) { const own = G.U.filter(u => u.side === 1 && u.type === 'sq' && active(u)); if (own.length) { const fx0 = own.reduce((n, u) => n + u.x, 0) / own.length, fy0 = own.reduce((n, u) => n + u.y, 0) / own.length; moveShip(G, s, clamp(fx0 + 200, W * 0.55, W - 60), clamp(fy0, 100, H - 100)); } }
  }
  const dx = s.tx - s.x, dy = s.ty - s.y, d = hyp(dx, dy); s.moving = d > 2;
  if (s.moving) { const k = Math.min(1, (s.speed * DT) / d); s.x += dx * k; s.y += dy * k; s.fx = dx / d; s.fy = dy / d; }
  else { s.fx = s.side ? -1 : 1; s.fy = 0; }
}
/** Where a beam from `u` would do most good: the angle that crosses the most enemy suits, less three for every friendly unit in the way. */
function beamAim(G: Battle, u: Unit, range: number, width: number): { ang: number; score: number; hit: number } | null {
  let best: { ang: number; score: number; hit: number } | null = null;
  for (let k = 0; k < 36; k++) {
    const ang = (k * Math.PI) / 18, dx = Math.cos(ang), dy = Math.sin(ang); let hit = 0, fr = 0;
    for (const e of G.U) { if (e === u || (e.type !== 'sq' && e.type !== 'hero') || !alive(e)) continue; const rx = e.x - u.x, ry = e.y - u.y, along = rx * dx + ry * dy, off = Math.abs(rx * dy - ry * dx); if (along < 0 || along > range || off > width / 2 + 6) continue; if (!same(e.side, u.side)) hit += e.type === 'sq' ? nAlive(e) : 3; else fr++; }
    const score = hit - 3 * fr; if (!best || score > best.score) best = { ang, score, hit };
  }
  return best;
}
function beamFireAt(G: Battle, u: Unit, b: { dmg: number; range: number; width: number }, ang: number, friend: number, name: string, wipe = false) {
  const dx = Math.cos(ang), dy = Math.sin(ang), beam = { ...WEAPONS.bazooka, n: name, method: 'artillery' as Method, area: true, beam: true };
  for (const e of G.U) {
    if (e === u || (e.type !== 'sq' && e.type !== 'hero') || !alive(e)) continue; const rx = e.x - u.x, ry = e.y - u.y, along = rx * dx + ry * dy, off = Math.abs(rx * dy - ry * dx);
    if (along < 0 || along > b.range || off > b.width / 2 + 6) continue;
    if (same(e.side, u.side)) { applyDamage(G, e, e.max * friend, u, beam, false); continue; } // your own units in the line: a share of their health
    if (e.leg?.id === 'mirror' && G.rng.chance(e.leg.t > 0 ? 1 : 0.5)) { if (G.fx) fx(G, { k: 'block', x: e.x, y: e.y, x2: u.x, y2: u.y, r: e.id, s: 'Reflected', col: '#fde047', ttl: 0.5 }); if (alive(u)) applyDamage(G, u, b.dmg, e, beam, false); continue; }
    if (wipe) { for (let i = 0; i < 5 && alive(e); i++) applyDamage(G, e, 2000, u, beam, false); }
    else if (e.type === 'sq') { for (let i = 0, n = nAlive(e); i < n && alive(e); i++) applyDamage(G, e, b.dmg, u, beam, false); }
    else applyDamage(G, e, b.dmg, u, beam, false);
  }
  if (G.fx) fx(G, { k: 'trail', x: u.x, y: u.y, x2: u.x + dx * b.range, y2: u.y + dy * b.range, ttl: 1.2, col: u.side ? '#fecaca' : '#e0f2fe' });
}
/** One beam along the best line: `dmg` to every enemy suit in it (and to an enemy ace), `friend` of that to your own. Returns whether it fired. */
function beamFire(G: Battle, u: Unit, b: { dmg: number; range: number; width: number }, min: number, friend: number, name: string, wipe = false): boolean {
  const aim = beamAim(G, u, b.range, b.width); if (!aim || aim.hit < min || aim.score <= 0) return false;
  beamFireAt(G, u, b, aim.ang, friend, name, wipe);
  return true;
}
/** Warn friendly units and charge the mothership's main cannon for 2.5s so allies can spread out of the firing line. */
export function chargeBeam(G: Battle, s: Unit, min = 1): boolean {
  if (s.type !== 'ship' || !s.beam || s.bmCd > 0 || s.bmCharge || s.hp <= 0) return false;
  const aim = beamAim(G, s, s.beam.range, s.beam.width); if (!aim || aim.hit < min || aim.score <= 0) return false;
  s.bmCharge = { t: 2.5, ang: aim.ang, range: s.beam.range, width: s.beam.width };
  msg(G, `${s.side ? 'Enemy mothership' : 'Your mothership'} is charging its main cannon — allies clearing the firing line!`);
  return true;
}
/** The mothership's main cannon (fires immediately). `min`: fire only when the line crosses at least this many enemy suits. */
export function fireBeam(G: Battle, s: Unit, min = 1): boolean {
  if (s.type !== 'ship' || !s.beam || s.bmCd > 0 || s.hp <= 0) return false;
  if (!beamFire(G, s, s.beam, min, SHIP_RULES.friend, 'Main cannon')) return false;
  s.bmCd = s.beam.cd; msg(G, `${s.side ? 'The enemy mothership' : 'Your mothership'} fires its main cannon`); return true;
}
/* ---------- movement ---------- */
export function goTo(u: Unit, x: number, y: number) { u.tx = clamp(x, 8, W - 8); u.ty = clamp(y, 8, H - 8); }
/** Swing the heading towards (x, y) at a fixed turn rate, so a full about-turn takes about half a second instead of stalling. */
function turn(u: Unit, x: number, y: number) {
  const a = Math.atan2(u.fy, u.fx); let d = Math.atan2(y, x) - a;
  if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
  const n = a + clamp(d, -TURN * DT, TURN * DT); u.fx = Math.cos(n); u.fy = Math.sin(n);
}
const TURN = 6; // radians per second
function layout(s: Unit) {
  const al = s.suits.filter(q => !q.dead), n = al.length, px = -s.fy, py = s.fx, k = Math.min(1, DT * 5);
  al.forEach((q, i) => { const o = (i - (n - 1) / 2) * 7; q.x += (s.x + px * o - q.x) * k; q.y += (s.y + py * o - q.y) * k; });
}
function move(G: Battle, u: Unit) {
  if ((u.type !== 'sq' && u.type !== 'hero') || !targetable(u)) return;
  if (u.stunT > 0 || (u.abOn && u.ability === 'siege')) { u.moving = false; if (u.type === 'sq') layout(u); return; }
  const isDying = u.type === 'sq' ? nAlive(u) <= 2 || u.morale < 30 : u.hp < u.max * 0.25 || u.emergency;
  let tx = u.tx, ty = u.ty, sp = u.speed, boost = false, faceTarget: Unit | null = null;
  if (u.side === 2 && !G.threeWay && (u.routing || u.withdraw)) { tx = u.x; ty = u.y < H / 2 ? -60 : H + 60; } // the third force leaves by the nearer of the top and bottom edges
  else if (u.routing) { tx = u.side ? W + 60 : -60; ty = u.y; sp *= 1.1; }
  else if (u.withdraw) {
    tx = u.side ? W + 60 : -60; ty = u.y;
    if (isDying) { if (u.pulled) sp *= RULES.pullSpeed; }
    else { sp *= 0.85; faceTarget = u.target && targetable(u.target) ? u.target : visEnemies(G, u.side).find(e => effD(u, e) <= maxRange(u)) ?? null; }
  }
  let guarding = false;
  if (u.type === 'hero' && u.guard && !u.withdraw && u.state === 'idle' && !u.chase) {
    const wd = u.guard, th = threatTo(G, wd), ux = th ? th.x - wd.x : u.side ? -1 : 1, uy = th ? th.y - wd.y : 0, d = hyp(ux, uy) || 1, off = wd.rad + u.rad + RULES.guardGap;
    tx = wd.x + (ux / d) * off; ty = wd.y + (uy / d) * off; u.tfx = ux / d; u.tfy = uy / d; guarding = true;
  }
  if (u.type === 'hero' && !u.withdraw) {
    const home = u.state === 'returning' ? ship(G, u.side) : null;
    if (home) {
      tx = home.x; ty = home.y; u.burnT -= DT;
      if (isDying) { sp *= 1.25; } else { faceTarget = u.target && targetable(u.target) ? u.target : visEnemies(G, u.side).find(e => effD(u, e) <= maxRange(u)) ?? null; }
    } else if (u.chase) { tx = u.chase.t.x; ty = u.chase.t.y; }
    if (!home && u.kiteT > 0 && u.target && targetable(u.target)) faceTarget = u.target; // backing off with the guns still on the blade
    if (((hyp(tx - u.x, ty - u.y) > (guarding ? 10 : 40) && !home) || (home && isDying) || u.chase || ((u.kiteT > 0 || u.rushT > 0) && !home && hyp(tx - u.x, ty - u.y) > 3)) && !u.hot) {
      sp = u.boost * (home ? (u.burnT > 0 ? 1.7 : 1.25) : 1); boost = true;
    }
    if (u.abOn && u.ability === 'transform') { sp = u.boost * 2; boost = false; }
  }
  const dash = u.passT > 0;
  if (u.ntT && u.ntT > 0) u.ntT -= DT;
  if (!dash && !u.routing && !u.withdraw && !(u.type === 'hero' && u.state === 'returning')) {
    const newtype = u.type === 'hero' && ((u.st.re >= 8 && u.st.pi >= 7) || u.nl || u.awT > 0);
    for (const ms of G.U) {
      if (ms.type !== 'ship' || !ms.bmCharge || !ms.beam || ms.hp <= 0) continue;
      if (!same(ms.side, u.side) && !newtype) continue;
      const dx = Math.cos(ms.bmCharge.ang), dy = Math.sin(ms.bmCharge.ang), rx = u.x - ms.x, ry = u.y - ms.y;
      const along = rx * dx + ry * dy, off = rx * (-dy) + ry * dx;
      if (along > -20 && along < ms.beam.range + 20 && Math.abs(off) < ms.beam.width / 2 + 24) {
        const sign = off >= 0 ? 1 : -1, push = ms.beam.width / 2 + 42 - Math.abs(off);
        tx = clamp(u.x + (-dy) * sign * push, 14, W - 14); ty = clamp(u.y + dx * sign * push, 14, H - 14);
        sp = Math.max(sp, u.type === 'hero' ? u.boost * (!same(ms.side, u.side) ? 1.2 : 1) : u.speed * 1.25);
        if (!same(ms.side, u.side) && (!u.ntT || u.ntT <= 0)) { u.ntT = 3; if (G.fx) fx(G, { k: 'txt', x: u.x, y: u.y, s: 'NEWTYPE!', ttl: 1.1, col: '#fde047' }); }
        break;
      }
    }
  }
  if (dash) { tx = u.px; ty = u.py; sp = (u.type === 'hero' ? u.boost * RULES.passHero : u.speed * RULES.passSpeed); boost = false; u.heat += RULES.passHeat * DT * hx(u); }
  if (u.slowT > 0 || u.backT > 0) sp *= 0.7;
  if (u.snT > 0 || u.satT > 0) sp = 0; // held by a wired claw, or bracing to fire the satellite cannon
  if (u.hot) sp *= 0.5;
  if (u.limT > 0) sp *= LIMITER.speed; else if (u.limX > 0) sp *= LIMITER.xSpeed;
  if (u.odT > 0) sp *= odOf(u.gen).speed; else if (u.odX > 0) sp *= OVERDRIVE.xSpeed;
  if (inWater(G.terr, u.x, u.y)) sp *= 0.5; else if (inForest(G.terr, u.x, u.y)) sp *= 0.8;
  const m = u.rad * 0.6 + 2;
  u.moving = hyp(tx - u.x, ty - u.y) > 1.5;
  if (u.moving && !u.routing && !dash && G.terr.blds.length) {
    // Steer round buildings: re-plan a few times a second, or when the goal moves or the corner is reached.
    if (G.t >= u.wT || hyp(u.wgx - tx, u.wgy - ty) > 12 || hyp(u.wx - u.x, u.wy - u.y) < 2.5) { [u.wx, u.wy] = waypoint(G.terr, u.x, u.y, tx, ty, m + 3); u.wgx = tx; u.wgy = ty; u.wT = G.t + 0.4; }
    tx = u.wx; ty = u.wy;
  }
  const dx = tx - u.x, dy = ty - u.y, d = hyp(dx, dy);
  if (u.moving && d > 0.01) {
    const st = Math.min(d, sp * DT); let nx = u.x + (dx / d) * st, ny = u.y + (dy / d) * st;
    if (inBld(G.terr, nx, ny, m)) { if (!inBld(G.terr, nx, u.y, m)) ny = u.y; else if (!inBld(G.terr, u.x, ny, m)) nx = u.x; else { nx = u.x; ny = u.y + (u.y < H / 2 ? -st : st); } }
    u.x = nx; u.y = ny;
    if (faceTarget) { const fx = faceTarget.x - u.x, fy = faceTarget.y - u.y, fl = hyp(fx, fy) || 1; turn(u, fx / fl, fy / fl); }
    else if (guarding && d < 6) turn(u, u.tfx, u.tfy);
    else turn(u, dx / d, dy / d);
    if (boost) { u.heat += RULES.boostHeat * DT * hx(u); u.grow.pi += 6 * DT; }
  } else turn(u, u.tfx, u.tfy);
  if (!u.routing && !u.withdraw) { u.x = clamp(u.x, 5, W - 5); u.y = clamp(u.y, 5, H - 5); }
  else if (u.x < -10 || u.x > W + 10 || (u.side === 2 && !G.threeWay && (u.y < -10 || u.y > H + 10))) { u.gone = true; u.chase = null; msg(G, u.routing ? `${sideName(G, u.side)} ${u.name} squad fled the field` : `${u.name} withdrew from the battle`); }
  if (u.type === 'sq') layout(u);
}
/** Does this unit fight by closing in? Melee squads, and aces whose main weapon is a blade or whose guns are empty. */
const closer = (u: Unit) => u.wp.some(x => x.w.melee) && (u.role === 'melee' || (u.type === 'hero' && (u.wp[0].w.melee || !u.wp.some(x => !x.w.melee && x.ammo > 0))));
/**
 * Dash-through. A melee unit that is closing on (or already fighting) an enemy squad or ace runs straight through it and out the far side,
 * striking everything it crosses once, instead of only standing next to it and slashing. Works the same for AI and for units under orders.
 */
function pass(G: Battle, u: Unit) {
  if (u.broke?.has('legs') || (u.type === 'sq' && u.suits.some(q => !q.dead && q.legs))) { u.passT = 0; return; } // legs shot off: no dash
  if ((u.type !== 'sq' && u.type !== 'hero') || !targetable(u)) return;
  if (u.passCd > 0) u.passCd -= DT;
  if (u.passT > 0) {
    u.passT -= DT;
    const bl = u.wp.filter(x => x.w.melee && !x.broken), m = bl.find(x => x.w.charge) ?? bl[0]; // a lance is made for this
    if (m && u.passHit.length < RULES.passHits) for (const e of G.U) {
      if (same(e.side, u.side) || (e.type !== 'sq' && e.type !== 'hero') || !targetable(e) || u.passHit.includes(e.id) || hyp(e.x - u.x, e.y - u.y) > u.rad + e.rad + 2) continue;
      u.passHit.push(e.id); u.passHitN++; if (u.passHit.length === 1) moment(G, u, 'dash_pass', { enemy: e.name, weapon: m.w.n });
      for (let i = 0, n = u.type === 'sq' ? nAlive(u) : 1; i < n && targetable(e); i++) shoot(G, u, m, e, { bonus: RULES.passBonus, mult: RULES.passDmg * (m.w.charge ?? 1) });
      if (e.type === 'sq') e.slowT = Math.max(e.slowT, RULES.passSlow);
      u.firedT = 5; if (u.passHit.length >= RULES.passHits) break;
    }
    if (u.passT <= 0 || hyp(u.px - u.x, u.py - u.y) < 3 || u.routing || u.stunT > 0 || u.state !== 'idle') { u.passT = 0; u.passCd = u.passHit.length ? RULES.passCd : 2; u.tx = u.x; u.ty = u.y; u.aiT = 0; }
    return;
  }
  const t = u.target;
  if (!t || u.passCd > 0 || G.phase !== 'fight' || !closer(u) || u.routing || u.withdraw || u.resup || u.hot || u.stunT > 0 || u.state !== 'idle' || (u.abOn && (u.ability === 'siege' || u.ability === 'transform'))) return;
  if (same(t.side, u.side) || (t.type !== 'sq' && t.type !== 'hero') || !targetable(t) || !t.vis[u.side]) return;
  const dx = t.x - u.x, dy = t.y - u.y, d = hyp(dx, dy) || 1, gap = d - u.rad - t.rad;
  if (gap > RULES.passMax || (gap > 6 && !u.moving)) return; // too far, or standing off on purpose
  const over = t.rad + u.rad + RULES.passOver, px = clamp(t.x + (dx / d) * over, 8, W - 8), py = clamp(t.y + (dy / d) * over, 8, H - 8), m = u.rad * 0.6 + 2;
  for (let k = 1; k <= 6; k++) if (inBld(G.terr, u.x + ((px - u.x) * k) / 6, u.y + ((py - u.y) * k) / 6, m)) return; // a wall is in the way
  u.passT = RULES.passT; u.px = px; u.py = py; u.passHit = []; u.passN++;
  if (u.type === 'hero') u.grow.pi += 2;
  fx(G, { k: 'trail', x: u.x, y: u.y, x2: px, y2: py, ttl: 0.5, col: u.col || '#e5e7eb' });
}
function separate(G: Battle) {
  const L = G.U.filter(u => (u.type === 'sq' || u.type === 'hero') && targetable(u));
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    if ((L[i].passT > 0 || L[j].passT > 0) && L[i].side !== L[j].side) continue; // dashing units pass through the enemy
    const a = L[i], b = L[j], md = a.rad + b.rad + (same(a.side, b.side) ? 6 : 2), dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy);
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
    if (same(h.side, u.side) || h.type !== 'hero' || !targetable(h) || h.state !== 'idle') continue;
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
export function resolvePrompt(G: Battle, p: Prompt, choice: 'pursue' | 'let' | 'auto') {
  const i = G.prompts.indexOf(p); if (i < 0) return; G.prompts.splice(i, 1);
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
  if (h.tal?.regen && h.hp < h.max) h.hp = Math.min(h.max, h.hp + h.max * h.tal.regen * DT); // Field repairs
  let rate = h.underT < 2 ? RULES.focusFire : RULES.focusIdle + (h.st.en - 5) * 0.5;
  if (h.auraOn) rate += RULES.focusAura;
  for (const o of G.U) if (same(o.side, h.side) && o.type === 'sq' && o.repair && active(o) && d2(o, h) < 40) { rate += 1; h.hp = Math.min(h.max, h.hp + o.repair * DT); break; }
  h.focus = Math.min(h.maxF, h.focus + rate * DT);
  if (h.repair) h.hp = Math.min(h.max, h.hp + h.repair * DT);
  if (h.abCd > 0) h.abCd -= DT; if (h.abT > 0) h.abT -= DT; if (h.counterT > 0) h.counterT -= DT;
  if (h.limCd > 0) h.limCd -= DT; if (h.limX > 0) h.limX -= DT;
  if (h.swpCd > 0) h.swpCd -= DT;
  if (h.finCd > 0) h.finCd -= DT; if (h.wideCd > 0) h.wideCd -= DT;
  if (h.fin) finTick(G, h);
  if (h.satT > 0 && (h.satT -= DT) <= 0) { h.satT = 0; satFire(G, h); }
  if (h.podOffT > 0) h.podOffT -= DT; if (h.qT > 0) h.qT -= DT; if (h.handT > 0) h.handT -= DT; if (h.duelT > 0) h.duelT -= DT;
  typeTick(G, h);
  if (h.leg) legendTick(G, h);
  if (h.pods.length) podTick(G, h);
  if (h.odCd > 0) h.odCd -= DT; if (h.odX > 0) h.odX -= DT; if (h.awT > 0) h.awT -= DT;
  if (h.odT > 0) { h.heat = 0; h.hot = false; if ((h.odT -= DT) <= 0) { h.odT = 0; h.odX = odOf(h.gen).after; h.focus = Math.min(h.focus, h.maxF * OVERDRIVE.focus); fx(G, { k: 'txt', x: h.x, y: h.y, s: 'OVERDRIVE SPENT', ttl: 1.2, col: '#fb923c' }); } }
  if (h.aw && !h.awUsed && h.hp < h.max * AWAKEN.hp && targetable(h)) { h.awUsed = true; h.awT = AWAKEN.t; h.focus = h.maxF; fx(G, { k: 'txt', x: h.x, y: h.y, s: 'AWAKENING', ttl: 1.6, col: '#fde047' }); msg(G, `${h.name} has awakened`); }
  if (h.rsT > 0) { for (const e of G.U) if (!same(e.side, h.side) && e.type !== 'ship' && targetable(e) && d2(e, h) < RESONANCE.rad) e.silT = Math.max(e.silT, 0.3); if ((h.rsT -= DT) <= 0) { h.rsT = 0; G.rsOn--; } }
  if (h.limT > 0) { h.heat = 0; h.hot = false; if ((h.limT -= DT) <= 0) { h.limT = 0; h.limX = LIMITER.after; fx(G, { k: 'txt', x: h.x, y: h.y, s: 'LIMITER SPENT', ttl: 1.2, col: '#fb923c' }); } }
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

/* ---------- hero abilities ---------- */
/** How much faster weapons fire under overdrive: Gen 10 (the suits that carry the sweep beam) runs it at full power. */
/** Heat built up: less with Cool running. */
const hx = (u: Unit) => (1 - (u.tal?.heat ?? 0)) * (u.trt?.has('coolant') ? 0.7 : 1);
const odRof = (a: Unit) => (1 + (a.tal?.rof ?? 0)) * (a.odT > 0 ? odOf(a.gen).rof : 1) * (a.leg ? a.leg.rof : 1) * (a.burstT > 0 && a.hl >= 3 ? 1.3 : 1);
/** Overdrive (Gen 7 and later): far faster, firing faster and hard to hit for a few seconds, then the pilot's Focus is spent. */
export function useOverdrive(G: Battle, h: Unit): boolean {
  if (!h.od || h.odCd > 0 || h.odT > 0 || h.odX > 0 || h.state !== 'idle' || !targetable(h) || h.stunT > 0) return false;
  const lv = odOf(h.gen); h.odT = lv.t * (h.trt?.has('overclock') ? 1.5 : 1); h.odCd = lv.cd; h.heat = 0; h.hot = false; h.firedT = 5;
  fx(G, { k: 'txt', x: h.x, y: h.y, s: 'OVERDRIVE', ttl: 1.4, col: '#ef4444' }); return true;
}
/** Resonance field (Gen 10): once a battle, nothing fired from range hits a friendly unit near the suit, and nearby enemies cannot fire. */
export function useResonance(G: Battle, h: Unit): boolean {
  if (!h.rs || h.rsUsed || !targetable(h) || h.state === 'docked') return false;
  h.rsUsed = true; h.rsT = RESONANCE.t; G.rsOn++; h.firedT = 5;
  fx(G, { k: 'txt', x: h.x, y: h.y, s: 'RESONANCE FIELD', ttl: 1.6, col: '#a7f3d0' }); msg(G, `${h.name} opens a resonance field`); return true;
}
/** Neural link (Gen 8 and later): the suit answers the pilot's mind, so a clear head (high Focus) fights better. */
export const neural = (u: Unit) => (u.nl && u.maxF ? (u.focus >= u.maxF * NEURAL.steps[1] ? 2 : u.focus >= u.maxF * NEURAL.steps[0] ? 1 : 0) : 0);
/** Limiter release (Gen 6 and later): a short burst far past the suit's limits, then a spell when it is spent. */
export function useLimiter(G: Battle, h: Unit): boolean {
  if (!h.lim || h.limCd > 0 || h.limT > 0 || h.limX > 0 || h.state !== 'idle' || !targetable(h) || h.stunT > 0) return false;
  h.limT = LIMITER.t; h.limCd = LIMITER.cd; h.heat = 0; h.hot = false; h.firedT = 5;
  fx(G, { k: 'txt', x: h.x, y: h.y, s: 'LIMITER RELEASE', ttl: 1.4, col: '#f87171' });
  return true;
}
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
    // Every ranged weapon on the suit fires once at every target the pilot can lock, plus two more (four at Gen 3). No Focus is spent.
    const guns = h.wp.filter(x => !x.w.melee && x.ammo > 0); if (!guns.length) return false;
    const reach = Math.max(...guns.map(x => x.w.rng)) * 1.2;
    const ts = en.filter(e => effD(h, e) <= reach && !losBlocked(G.terr, h.x, h.y, e.x, e.y)).sort((a, b) => d2(h, a) - d2(h, b)).slice(0, locks(h) + (h.abLvl >= 2 ? 4 : 2));
    if (!ts.length) return false;
    for (const t of ts) for (const g of guns) { if (g.ammo <= 0 || !targetable(t) || effD(h, t) > g.w.rng * 1.2) continue; g.ammo = Math.max(0, g.ammo - 1); shoot(G, h, g, t, { bonus: 1 }); }
    h.locked = ts; h.lockT = G.t; h.heat += 30;
  } else if (h.ability === 'overwatch') { h.abT = 12; }
  else { h.abOn = !h.abOn; if (!h.abOn && h.ability === 'transform' && h.abLvl < 2) h.stunT = 1; if (h.abOn) h.chase = null; }
  h.abCd = ABILITY_CD[h.ability]; h.firedT = 5;
  fx(G, { k: 'txt', x: h.x, y: h.y, s: h.ability.toUpperCase(), ttl: 1.2, col: '#93c5fd' });
  return true;
}

/* ---------- levelling up in the field (both sides) ---------- */
function levelTick(G: Battle, u: Unit) {
  const xp = u.xp0 + u.rec.killXP + u.rec.assistXP + (RULES.takenXP * u.rec.taken) / u.max0; let got: StatKey[];
  if (u.type === 'sq') {
    const need = SQUAD_RANK_XP[u.sqRank]; if (need === undefined || xp < need || u.sqRank >= u.sqMax) return;
    u.sqRank++; if (!u.elite) u.rank = Math.min(3, 1 + u.sqRank);
    got = allocate(u.grow, SQUAD_POINTS, SQUAD_KEYS, u.st, u.sqCap + (MASS_GEN[u.gen]?.st ?? 0), VAR_GROW[u.kind as VarKey] ?? ['sh']);
  } else {
    if (u.rank >= 5 || xp < RANK_XP[u.rank + 1]) return;
    u.rank++; got = allocate(u.grow, RANK_POINTS[u.rank] - 1, HERO_KEYS, u.st, (u.rank >= 5 ? (u.side === 0 ? PILOT_CAP.legend : PILOT_CAP.foeLegend) : PILOT_CAP.ace) + u.over, ['re', 'sh']);
  }
  for (const k of got) {
    u.st[k]++;
    if (k !== 'en') continue;
    if (u.type === 'hero') { u.maxF += 10; u.focus += 10; }
    else { const add = Math.round(u.suitHp * TOUGH_HP); for (const s of u.suits) if (!s.dead) { s.max += add; s.hp += add; } }
  }
  u.ups.push(...got);
  fx(G, { k: 'txt', x: u.x, y: u.y, s: 'LEVEL UP', ttl: 2, col: '#86efac' });
  if (u.side === 0) msg(G, `${u.name}${u.type === 'sq' ? ' squad' : ''} levelled up: ${got.map(k => STAT_LABEL[k]).join(', ')}`); else if (u.type === 'hero') msg(G, `${u.name} is getting stronger`);
  for (const o of G.U) if (same(o.side, u.side) && o.type === 'sq' && alive(o) && d2(o, u) < 80) o.morale = Math.min(100, o.morale + 8); // the unit next to you just proved itself
}

/**
 * Support squads work on the nearest enemy every few seconds: jam its legs (slow), jam its main weapon, or fire a flash shell that
 * blinds whatever stands where it lands, friend or foe. Each effect has to get past the target's Reaction. This is how a support squad earns experience.
 */
function jam(G: Battle, u: Unit) {
  let t: Unit | null = null, bd = RULES.jamRange;
  for (const e of G.U) { if (same(e.side, u.side) || (e.type !== 'sq' && e.type !== 'hero') || !targetable(e) || !e.vis[u.side]) continue; const d = d2(u, e); if (d < bd) { bd = d; t = e; } }
  if (!t) { u.jamCd = 1; return; }
  u.jamCd = RULES.jamCd; u.firedT = 5;
  const kind = t.role === 'melee' || t.wp[0]?.w.melee ? 'slow' : t.role === 'sniper' || t.role === 'artillery' ? 'blind' : (['jam', 'slow', 'blind'] as const)[u.jamN % 3];
  u.jamN++;
  const land = (o: Unit, k: 'slow' | 'blind' | 'jam') => {
    if (G.rng.next() >= curve(u.st.sh + RULES.jamAtt - o.st.re)) return;
    if (k === 'slow') o.slowT = Math.max(o.slowT, RULES.jamSlow); else if (k === 'blind') o.headT = Math.max(o.headT, RULES.jamBlind); else o.jamT = Math.max(o.jamT, RULES.jamWeapon);
    o.lastHit.set(u.id, G.t); u.rec.assistXP += RULES.jamXP * (o.type === 'hero' ? 2 : 1); u.rec.part = true; u.grow.sh += 30; u.rec.jams = (u.rec.jams || 0) + 1;
    fx(G, { k: 'txt', x: o.x, y: o.y, s: k === 'slow' ? 'LEGS JAMMED' : k === 'blind' ? 'BLINDED' : 'WEAPON JAMMED', ttl: 1, col: '#c4b5fd' });
  };
  if (kind !== 'blind') { fx(G, { k: 'trail', x: u.x, y: u.y, x2: t.x, y2: t.y, ttl: 0.3, col: '#c4b5fd' }); land(t, kind); return; }
  const lx = t.x + G.rng.range(-RULES.flashScatter, RULES.flashScatter), ly = t.y + G.rng.range(-RULES.flashScatter, RULES.flashScatter);
  fx(G, { k: 'boom', x: lx, y: ly, r: RULES.flashR, ttl: 0.35 });
  for (const o of G.U) {
    if ((o.type !== 'sq' && o.type !== 'hero') || !targetable(o) || hyp(o.x - lx, o.y - ly) > RULES.flashR + o.rad) continue;
    if (!same(o.side, u.side)) land(o, 'blind');
    else if (o !== u) { o.headT = Math.max(o.headT, RULES.jamBlind / 2); fx(G, { k: 'txt', x: o.x, y: o.y, s: 'BLINDED', ttl: 1, col: '#fca5a5' }); } // the flash does not care whose eyes they are
  }
}
/* ---------- per-tick upkeep: morale, heat, supply, repairs, scrap ---------- */
function upkeep(G: Battle, u: Unit) {
  if (u.type === 'ship') return;
  u.underT += DT;
  for (const k of ['firedT', 'headT', 'backT', 'slowT', 'stunT', 'jamT', 'silT', 'snT', 'kiteT', 'rushT'] as const) if (u[k] > 0) u[k] -= DT;
  if (u.type === 'turret') { if (!u.awake && alive(u)) u.awake = G.U.some(o => o.side === 0 && targetable(o) && d2(o, u) < 90); return; }
  if (u.type === 'hero') heroTick(G, u);
  if (!targetable(u)) return;
  levelTick(G, u);
  u.heat = Math.max(0, u.heat - (inWater(G.terr, u.x, u.y) ? RULES.coolWater : RULES.cool) * DT);
  if (!u.hot && u.heat >= RULES.hotAt) { u.hot = true; fx(G, { k: 'txt', x: u.x, y: u.y, s: 'OVERHEAT', ttl: 1.2, col: '#fb923c' }); } else if (u.hot && u.heat <= RULES.coolTo) u.hot = false;
  const s = ship(G, u.side);
  if (s && d2(u, s) < SHIP.resupply) {
    for (const x of u.wp) if (x.ammo < x.max) x.ammo = Math.min(x.max, x.ammo + x.max * 0.1 * DT);
    if (u.load.length) { G.banked.push(...u.load); msg(G, `${u.name} unloaded ${u.load.length} salvage`); u.load = []; }
  }
  // Scrap: stand next to a pile to collect it.
  if (u.side === 0 && !u.routing && u.load.length < u.cap && G.piles.length) {
    for (const p of G.piles) {
      if (p.taken || d2(u, p) > RULES.collectR + u.rad) continue;
      p.prog += (DT * (u.repair && u.type === 'sq' ? 2 : 1)) / (u.type === 'hero' ? RULES.collectHero : RULES.collectSq);
      if (p.prog >= 1) { p.taken = true; u.load.push(p.loot); u.rec.assistXP += RULES.collectXP; u.rec.part = true; if (u.pile === p) u.pile = null; fx(G, { k: 'txt', x: p.x, y: p.y, s: p.loot.k === 'junk' ? 'scrap' : 'FOUND SOMETHING', ttl: 1.5, col: p.loot.k === 'junk' ? '#d1d5db' : '#fde047' }); }
      break;
    }
  }
  if (u.type !== 'sq') return;
  if (u.repair && !u.routing) for (const o of G.U) {
    if (o === u || !same(o.side, u.side) || o.type !== 'sq' || !active(o) || d2(u, o) > 40) continue;
    let q: SuitRT | null = null; for (const x of o.suits) if (!x.dead && x.hp < x.max && (!q || x.hp < q.hp)) q = x;
    if (q) { const h = Math.min(q.max - q.hp, u.repair * DT); q.hp += h; u.rec.assistXP += h * RULES.repairXP; u.grow.en += h * 0.4; u.grow.re += h * 0.4; u.rec.part = true; }
  }
  if (u.role === 'support' && !u.routing && !u.withdraw && G.phase === 'fight' && (u.jamCd -= DT) <= 0) jam(G, u);
  const k = u.auraOn ? 0.5 : 1;
  if (u.flankT > 0) { u.morale -= u.flankL * DT * k; if ((u.flankT -= DT) <= 0) u.flankL = 0; }
  for (const e of G.U) if (e.type === 'hero' && !same(e.side, u.side) && targetable(e) && d2(u, e) < 50) { u.morale -= RULES.moraleAce * DT * k; break; }
  if (u.underT > 5 && !u.routing) u.morale = Math.min(100, u.morale + RULES.moraleRegen * DT);
  if (u.sw) u.morale = 100; // the swarm never breaks
  if (!u.routing && u.morale <= 0) { u.routing = true; u.routs++; u.order = null; u.target = null; u.rallyT = 0; msg(G, `${sideName(G, u.side)} ${u.name} squad is routing!`); }
  if (u.routing) {
    let near = false; for (const e of G.U) if (!same(e.side, u.side) && targetable(e) && e.type !== 'ship' && d2(u, e) < RULES.rallyDist) { near = true; break; }
    u.rallyT = near ? 0 : u.rallyT + DT;
    if (u.rallyT >= RULES.rallyT) { u.routing = false; u.morale = Math.max(10, RULES.rallyTo - 10 * (u.routs - 1)); u.tx = u.ax = u.x; u.ty = u.ay = u.y; msg(G, `${sideName(G, u.side)} ${u.name} squad rallied`); }
  }
  u.morale = Math.max(0, u.morale);
}
function objectives(G: Battle) {
  for (const c of G.cps) {
    const n = [0, 0, 0]; // the third force holds no ground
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
    const e = G.events.shift()!;
    if (e.side === 2) { // the third force: aces only, in from the top or bottom edge at the middle of the field, attacking whoever is there
      e.army.heroes.forEach((h, i) => { const u = mkHero(G, 2, h, clamp(W / 2 + (i - (e.army.heroes.length - 1) / 2) * 46, 30, W - 30), e.edge === 'bottom' ? H - 8 : 8); u.fy = e.edge === 'bottom' ? -1 : 1; u.fx = 0; u.tx = u.ax = u.x; u.ty = u.ay = H / 2; });
      if (G.fx) fx(G, { k: 'txt', x: W / 2, y: e.edge === 'bottom' ? H - 30 : 30, s: 'THIRD FORCE', ttl: 2.5, col: '#f0abfc' });
      updVis(G);
    } else placeArmy(G, 1, e.army, true);
    msg(G, e.msg);
    for (const u of G.U) if (u.side === 1 && u.type !== 'turret' && u.x > W - 70) { u.ax = u.tx = u.x; u.ay = u.ty = u.y; }
  }
}
/** A unit the swarm has taken over: it now fights for the swarm. */
function assimilate(G: Battle, u: Unit) {
  Object.assign(u, { side: 1 as Side, sw: true, ai: true, inf: 0, order: null, target: null, chase: null, guard: null, morale: 100, routing: false, withdraw: false, resup: false, pulled: false, limT: 0, odT: 0, rsT: 0 });
  G.swarm!.turned.push(u.name); msg(G, `${u.type === 'hero' ? u.name : u.name + ' squad'} has been assimilated. It fights for the swarm now`);
  if (G.fx) fx(G, { k: 'txt', x: u.x, y: u.y, s: 'ASSIMILATED', ttl: 1.8, col: '#c084fc' });
}
/** An ace cuts away the infected parts of the suit: most of the infection gone, a quarter of the suit's health with it. */
export function cutAway(G: Battle, u: Unit): boolean {
  if (!G.swarm || u.type !== 'hero' || u.side !== 0 || u.inf < 10 || !targetable(u)) return false;
  u.inf = Math.max(0, u.inf - INFECT.cut); u.hp = Math.max(1, u.hp - u.max * INFECT.cutHp); u.firedT = 5;
  if (G.fx) fx(G, { k: 'txt', x: u.x, y: u.y, s: 'CUT AWAY', ttl: 1.2, col: '#fbbf24' }); msg(G, `${u.name} cut away the infected parts of the suit`); return true;
}
/** A unit too far gone takes the swarm around it down with it. */
export function selfDestruct(G: Battle, u: Unit): boolean {
  if (!G.swarm || u.side !== 0 || u.inf < INFECT.selfAt || !targetable(u) || (u.type !== 'sq' && u.type !== 'hero')) return false;
  const blast = { ...WEAPONS.bazooka, n: 'Self-destruct', method: 'artillery' as Method };
  for (const e of G.U) if (!same(e.side, u.side) && (e.type === 'sq' || e.type === 'hero') && alive(e) && d2(e, u) < INFECT.blastR) for (let i = 0; i < 5 && alive(e); i++) applyDamage(G, e, INFECT.blastDmg, u, blast, false);
  G.swarm.spent.push(u.name); msg(G, `${u.type === 'hero' ? u.name : u.name + ' squad'} self-destructed to take the swarm with them`);
  if (G.fx) fx(G, { k: 'boom', x: u.x, y: u.y, r: INFECT.blastR, ttl: 1.2 });
  if (u.type === 'hero') { u.hp = 0; u.dead = true; u.kia = true; u.ejected = false; } else for (const x of u.suits) x.dead = true;
  u.inf = 0; return true;
}
/** Sweep beam (Gen 10): one beam across the field that destroys every enemy in it. Your own units in it are badly hurt. */
export function useSweep(G: Battle, u: Unit, min = 1): boolean {
  if (!u.swp || u.swpCd > 0 || !targetable(u) || u.state !== 'idle' || u.stunT > 0) return false;
  if (!beamFire(G, u, { dmg: 2000, range: SWEEP.range, width: SWEEP.width }, min, SWEEP.friend, 'Sweep beam', true)) return false;
  u.swpCd = SWEEP.cd; u.firedT = 5; msg(G, `${u.name} fires a sweep beam`);
  if (G.fx) fx(G, { k: 'txt', x: u.x, y: u.y, s: 'SWEEP BEAM', ttl: 1.4, col: '#e0f2fe' });
  return true;
}
/** The swarm battle: send the next wave when it is due, and count the time an ace of yours spends at the core. */
/** How much of the infection reaches a unit: aces in suits above Gen 3 resist it (`INFECT.res`). */
const infRes = (u: Unit) => u.type === 'hero' ? Math.max(INFECT.resMin, 1 - INFECT.res * Math.max(0, (u.gen ?? 1) - 3)) : 1;
function swarmTick(G: Battle) {
  const S = G.swarm!, core = G.U.find(u => u.type === 'ship' && u.side === 1);
  for (const u of G.U) { // infection spreads, support squads clean it, the AI cuts it away or makes the sacrifice, and at 100 the unit turns
    if (u.side !== 0 || !u.inf || !alive(u)) continue;
    u.inf = Math.min(100, u.inf + INFECT.spread * infRes(u) * DT);
    for (const o of G.U) if (o !== u && o.side === 0 && o.type === 'sq' && o.role === 'support' && alive(o) && !o.routing && d2(o, u) < INFECT.purgeR) { u.inf = Math.max(0, u.inf - INFECT.purge * DT); break; }
    if (u.ai) {
      if (u.type === 'hero' && u.inf >= INFECT.aiCut && u.hp > u.max * 0.45) cutAway(G, u);
      else if (u.inf >= INFECT.aiSelf && G.U.some(e => e.sw && e.side === 1 && alive(e) && d2(e, u) < INFECT.blastR)) { selfDestruct(G, u); continue; }
    }
    if (u.inf >= 100) assimilate(G, u);
  }
  if (G.t >= S.next) {
    S.wave++; S.next += SWARM.every;
    const live = G.U.filter(u => u.sw && alive(u)).length, n = Math.round(Math.min(SWARM.perWave * S.cnt, (SWARM.base + SWARM.grow * (S.wave - 1)) * S.cnt, SWARM.maxAlive * S.cnt - live));
    const rank = Math.min(5, Math.floor((S.wave - 1) / SWARM.rankEvery)), gen = Math.min(3, 1 + Math.floor((S.wave - 1) / SWARM.genEvery)), squads: SquadDef[] = [];
    for (let i = 0; i < n; i++) {
      const edge = G.rng.int(3), x = edge === 0 ? W - 20 : G.rng.range(W * 0.45, W - 40), y = edge === 0 ? G.rng.range(40, H - 40) : edge === 1 ? 12 : H - 12;
      squads.push({ ref: `w${S.wave}-${i}`, name: 'Swarm', variant: 'M', suits: 5, rank, gen, ai: true, aggr: 2, swarm: true, x, y });
    }
    if (squads.length) { placeArmy(G, 1, { ship: false, squads, heroes: [] }, true); msg(G, `Wave ${S.wave}: ${squads.length} swarm units`); if (G.fx) fx(G, { k: 'txt', x: W - 140, y: 40, s: `WAVE ${S.wave}`, ttl: 2, col: '#cbd5e1' }); updVis(G); }
  }
  if (!core) return;
  if (!S.open) { S.downed = 0; for (const u of G.U) if (u.sw) for (const x of u.suits) if (x.dead) S.downed++; if (S.downed >= S.openAt) { S.open = true; msg(G, 'The swarm is thinning: the core is open. Send an ace in!'); if (G.fx) fx(G, { k: 'txt', x: core.x, y: core.y - 50, s: 'CORE OPEN', ttl: 2.5, col: '#fde047' }); } else { S.prog = 0; return; } }
  const at = G.U.some(u => u.side === 0 && u.type === 'hero' && targetable(u) && d2(u, core) < core.rad + SWARM.reach);
  if (at && !S.told) { S.told = true; msg(G, 'An ace has reached the core. Hold there!'); }
  S.prog = at ? S.prog + DT : Math.max(0, S.prog - DT * 0.5);
}
const hasForce = (G: Battle, s: Side) => G.U.some(u => u.side === s && (u.type === 'hero' ? !u.dead && !u.gone : u.type === 'sq' && alive(u) && !u.routing));
function end(G: Battle, outcome: BattleResult['outcome'], why: string) { if (!G.over) G.over = { outcome, why }; }
/** How far the three-way objective is: enemy suits destroyed by you, a mothership sunk, enemy units disabled or given up, or the field cleared. */
export function objProgress(G: Battle): { done: number; need: number; why: string; text: string } {
  const o = G.obj ?? { k: 'clear' };
  if (o.k === 'quota') { const need = o.n ?? 12, done = G.U.filter(u => u.side === 0).reduce((n, u) => n + u.rec.kills.reduce((a, b) => a + b, 0), 0); return { done, need, why: `you destroyed ${need} enemy suits`, text: `Enemy suits destroyed ${Math.min(done, need)}/${need}` }; }
  if (o.k === 'flagship') { const t = o.target ?? 1, sh = G.U.find(u => u.type === 'ship' && u.side === t); const done = !sh || sh.hp <= 0 ? 1 : 0; return { done, need: 1, why: 'the target mothership went down', text: `Target mothership ${sh ? Math.max(0, Math.round((sh.hp / sh.max) * 100)) : 0}%` }; }
  if (o.k === 'pacify') { const need = o.n ?? 4, P = (G.pac ??= new Set()); for (const u of G.U) if (u.side !== 0 && (u.surr || (u.type === 'hero' && u.broke.size >= 1) || (u.type === 'sq' && u.suits.some(q => q.arm)))) P.add(u.id); const done = P.size; /* a unit disarmed once counts, even if it is destroyed later */ return { done, need, why: `you disarmed ${need} enemy units`, text: `Enemy units disarmed ${Math.min(done, need)}/${need}` }; }
  const left = G.U.filter(u => u.side !== 0 && (u.type === 'sq' ? alive(u) && !u.routing : u.type === 'hero' && !u.dead && !u.gone)).length;
  return { done: left ? 0 : 1, need: 1, why: 'you cleared the field', text: `Enemy units left ${left}` };
}
function checkEnd(G: Battle) {
  const s0 = G.U.find(u => u.type === 'ship' && u.side === 0), s1 = G.U.find(u => u.type === 'ship' && u.side === 1);
  if (G.swarm) {
    if (s0 && s0.hp <= 0) return end(G, 'lose', 'your mothership was destroyed');
    if (!hasForce(G, 0)) return end(G, 'lose', 'all your units were destroyed');
    if (G.swarm.prog >= SWARM.need) return end(G, 'win', 'an ace reached the core');
    if (G.t >= G.limit) end(G, 'lose', 'the swarm wore your army down');
    return;
  }
  if (G.threeWay) {
    if (s0 && s0.hp <= 0) return end(G, 'lose', 'your mothership was destroyed');
    if (!hasForce(G, 0)) return end(G, 'lose', 'all your units were destroyed or routed');
    const p = objProgress(G);
    if (p.done >= p.need) return end(G, 'win', p.why);
    if (!hasForce(G, 1) && !hasForce(G, 2) && G.obj?.k !== 'flagship') return end(G, 'draw', 'the armies were gone before the objective was met'); // a mothership can still be sunk with its army gone
    if (G.t >= G.limit) end(G, 'draw', 'time ran out before the objective was met');
    return;
  }
  if (G.arena) {
    if (!hasForce(G, 0)) return end(G, 'lose', 'every ace of yours was shot down');
    if (!hasForce(G, 1)) return end(G, 'win', 'every legend was shot down');
    if (G.t >= G.limit) { const left = (sd: Side) => G.U.filter(u => u.side === sd && u.type === 'hero').reduce((n, u) => n + (u.dead || u.gone ? 0 : Math.max(0, u.hp) / u.max), 0); const a = left(0), b = left(1); end(G, a > b ? 'win' : 'lose', 'time ran out: the side with more strength left takes it'); }
    return;
  }
  if (s0 && s0.hp <= 0) return end(G, 'lose', 'your mothership was destroyed');
  if (!hasForce(G, 0)) return end(G, 'lose', 'all your units were destroyed or routed');
  if (G.type === 'scrap') {
    if (G.t >= G.limit) end(G, 'win', 'collection time is up');
    else if (G.piles.length && G.piles.every(p => p.taken) && !G.U.some(u => u.side === 0 && alive(u) && u.load.length)) end(G, 'win', 'all the salvage is aboard');
    return;
  }
  if (s1 && s1.hp <= 0) return end(G, 'win', 'the enemy mothership was destroyed');
  if (!hasForce(G, 1) && !G.events.some(e => e.side !== 2)) return end(G, 'win', 'all enemy units were destroyed or routed');
  if (G.type === 'hold' && G.t >= G.holdT) return end(G, 'win', 'you held the line');
  if (G.cps.length) for (const s of [0, 1] as const) if (G.score[s] >= RULES.capTarget) return end(G, s === 0 ? 'win' : 'lose', s === 0 ? 'you held the objectives' : 'the enemy held the objectives');
  if (G.t >= G.limit) { if (G.cps.length && G.score[0] !== G.score[1]) end(G, G.score[0] > G.score[1] ? 'win' : 'lose', 'time ran out'); else end(G, 'draw', 'time ran out — both sides pulled back'); }
}
/** Player pulls the whole army out: the mission fails but the retreat fee is paid. */
export function retreat(G: Battle) { end(G, G.type === 'scrap' ? 'win' : 'retreat', G.type === 'scrap' ? 'you called the collection off' : 'you ordered a retreat'); }

export function step(G: Battle) {
  if (G.phase !== 'fight' || G.over) return;
  G.t += DT;
  events(G);
  if (G.swarm) swarmTick(G);
  if ((G.visT -= DT) <= 0) { updVis(G); G.visT = 0.25; }
  if ((G.cmdT -= DT) <= 0) { G.cmdT = 4; for (const s of (G.threeWay ? [0, 1, 2] : [0, 1]) as Side[]) if (G.cmdAI[s]) commander(G, s); }
  for (const u of G.U) { if ((u.type !== 'sq' && u.type !== 'hero') || u.withdraw) continue; if ((u.aiT -= DT) <= 0) { u.aiT = 0.5; if (u.ai) think(G, u); else manual(G, u); } }
  G.guards = 0;
  for (const u of G.U) {
    if (u.guardCd > 0) u.guardCd -= DT;
    if (!u.guard) continue;
    u.guardT -= DT; const wd = u.guard;
    if (!targetable(u) || u.state !== 'idle' || !targetable(wd) || (u.ai && u.guardT <= 0 && !wd.withdraw) || (u.ai && u.shieldHp <= 0 && !wd.withdraw)) { u.guard = null; u.guardCd = RULES.guardCd; } else G.guards++;
  }
  for (const u of G.U) pass(G, u);
  for (const u of G.U) if (u.type === 'ship') steer(G, u); else move(G, u);
  separate(G);
  for (const u of G.U) fire(G, u);
  for (const u of G.U) upkeep(G, u);
  objectives(G);
  for (const p of [...G.prompts]) if (G.t - p.t > RULES.promptT) resolvePrompt(G, p, 'auto');
  for (let i = G.FX.length - 1; i >= 0; i--) if ((G.FX[i].ttl -= DT) <= 0) G.FX.splice(i, 1);
  checkEnd(G);
}


/* ---------- kinds of human: what each type's specialty does in battle ---------- */
const PSYW: Weapon = { ...WEAPONS.saber, n: 'Psycho wave', method: 'melee', area: true };
/** `thief` turns `owner`'s pods on their own pilot: each pod fires once at its owner, then they are held back for `t` s. */
export function takePods(G: Battle, thief: Unit, owner: Unit, t: number) {
  const ps = owner.pods.filter(p => !p.gone); if (!ps.length || !targetable(owner)) return 0;
  for (const p of ps) { const x = owner.wp.find(q => q.w.id === p.w); if (x && targetable(owner)) { shoot(G, thief, x, owner, { from: p }); if (G.fx) fx(G, { k: 'trail', x: p.x, y: p.y, x2: owner.x, y2: owner.y, ttl: 0.5, col: thief.leg?.col ?? '#c084fc' }); } }
  owner.podOffT = Math.max(owner.podOffT, t);
  if (G.fx) fx(G, { k: 'txt', x: owner.x, y: owner.y, s: 'Pods taken', ttl: 1.4, col: thief.leg?.col ?? '#c084fc' });
  msg(G, `${thief.name} took over ${owner.name}'s pods`); return ps.length;
}
function typeTick(G: Battle, h: Unit) {
  if (h.burstT > 0) h.burstT -= DT;
  if (!targetable(h) || h.state !== 'idle') return;
  const low = h.hp < h.max * TYPE.burstAt;
  if (h.human === 2 && low && h.burstT <= 0 && h.burstN < (h.hl >= 3 ? 2 : 1)) { // Coordinator: focus burst
    h.burstN++; h.burstT = TYPE.burstT[h.hl - 1]; h.focus = h.maxF;
    if (G.fx) fx(G, { k: 'txt', x: h.x, y: h.y, s: 'Focus burst', ttl: 1.4, col: '#93c5fd' }); msg(G, `${h.name}: Focus burst`);
  }
  if (h.human === 3 && h.hl >= 3 && low && !h.psyUsed) { // Awakened: psycho wave
    const foes = G.U.filter(e => !same(e.side, h.side) && (e.type === 'hero' || e.type === 'sq') && targetable(e) && d2(e, h) < TYPE.psyR);
    if (foes.length) {
      h.psyUsed = true; if (G.fx) { fx(G, { k: 'ring', x: h.x, y: h.y, r: TYPE.psyR, col: '#e9d5ff', ttl: 1.2 }); fx(G, { k: 'txt', x: h.x, y: h.y, s: 'Psycho wave', ttl: 1.4, col: '#e9d5ff' }); } msg(G, `${h.name}: Psycho wave`);
      for (const e of foes) { if (e.type === 'hero' && e.pods.some(p => !p.gone) && e.st.re < h.st.re) takePods(G, h, e, 8); applyDamage(G, e, 110, h, PSYW, false); const dx = e.x - h.x, dy = e.y - h.y, d = hyp(dx, dy) || 1; e.x = e.tx = clamp(e.x + (dx / d) * 60, 8, W - 8); e.y = e.ty = clamp(e.y + (dy / d) * 60, 8, H - 8); e.stunT = Math.max(e.stunT, 2); e.podOffT = Math.max(e.podOffT, 8); }
    }
  }
  if (h.human === 5 && h.hl >= 3 && !h.fieldUsed && h.hp < h.max * 0.5) { // True Innovator: quantum field
    const foes = G.U.filter(e => !same(e.side, h.side) && (e.type === 'hero' || e.type === 'sq') && targetable(e) && d2(e, h) < TYPE.fieldR);
    if (foes.length) { h.fieldUsed = true; for (const e of foes) e.silT = Math.max(e.silT, TYPE.fieldT); if (G.fx) { fx(G, { k: 'ring', x: h.x, y: h.y, r: TYPE.fieldR, col: '#86efac', ttl: TYPE.fieldT }); fx(G, { k: 'txt', x: h.x, y: h.y, s: 'Quantum field', ttl: 1.4, col: '#86efac' }); } msg(G, `${h.name}: Quantum field`); }
  }
  if ((h.podShotT -= DT) > 0) return; h.podShotT = 1; // an ace under pod attack shoots the pods down, if it is good enough against the one who flies them
  let best: { p: Pod; o: Unit; d: number } | null = null;
  for (const o of G.U) { if (same(o.side, h.side) || o.type !== 'hero' || !o.pods.length || o.dead) continue; for (const p of o.pods) { if (p.gone) continue; const d = d2(p, h); if (d < 60 && (!best || d < best.d)) best = { p, o, d }; } }
  if (!best) return;
  const me = (h.st.sh + h.st.re) / 2 + (h.human >= 3 ? TYPE.podMul : 0), them = best.o.st.re + (best.o.human === 3 && best.o.hl >= 2 ? TYPE.podMul : 0) + (best.o.trt?.has('psyframe') ? 2 : 0);
  if (G.fx) fx(G, { k: 'shot', x: h.x, y: h.y, x2: best.p.x, y2: best.p.y, ttl: 0.15, col: '#e2e8f0' });
  if (G.rng.next() < curve(me - them)) { if (--best.p.hp <= 0) { best.p.gone = true; if (G.fx) { fx(G, { k: 'spark', x: best.p.x, y: best.p.y, r: 7, col: '#fbbf24', ttl: 0.4 }); fx(G, { k: 'txt', x: best.p.x, y: best.p.y, s: 'Shot down', ttl: 1, col: '#fbbf24' }); } } }
}

/* ---------- legends (the Legends' Arena) ---------- */
/** How long an arena fight runs before the side with more strength left takes it. */
export const LEG_LIMIT = 300;
/** Most a blade in hand turns aside (against an equal blade about 30%, against a far better one about 10%). */
export const PARRY = 0.4;
/** Share of the damage that reaches a legend. */
export const LEG_TAKE = 0.45;
/** Each legend beyond the first raises that share by this much: together they cover each other, so each one is made easier to bring down. */
export const LEG_TEAM = 0.4;
const LEGW: Weapon = { ...WEAPONS.saber, n: 'Signature move', method: 'melee', area: true };
const foesOf = (G: Battle, h: Unit) => G.U.filter(e => !same(e.side, h.side) && (e.type === 'hero' || e.type === 'sq') && targetable(e));
const meleeOf = (h: Unit) => h.wp.find(x => x.w.melee) ?? h.wp[0];
const gunOf = (h: Unit) => h.wp.filter(x => !x.w.melee && !x.w.lock && !x.w.pods).sort((a, b) => b.w.rng - a.w.rng)[0] ?? h.wp[0];
/** Move the suit next to `t`, on the side away from where it came from, leaving a streak. */
function blinkTo(G: Battle, h: Unit, t: Unit, gap = 12, behind = true) {
  const dx = t.x - h.x, dy = t.y - h.y, d = hyp(dx, dy) || 1, ux = dx / d, uy = dy / d, k = behind ? 1 : -1;
  const nx = clamp(t.x + ux * gap * k, 8, W - 8), ny = clamp(t.y + uy * gap * k, 8, H - 8);
  if (G.fx) fx(G, { k: 'trail', x: h.x, y: h.y, x2: nx, y2: ny, ttl: 0.6, col: h.leg!.col });
  h.x = h.tx = h.ax = nx; h.y = h.ty = h.ay = ny; h.tfx = -ux * k; h.tfy = -uy * k;
}
function callOut(G: Battle, h: Unit, r = 30) {
  const L = h.leg!; msg(G, `${h.name}: ${L.call}`);
  if (G.fx) { fx(G, { k: 'call', x: h.x, y: h.y, s: L.call, r: h.id, col: L.col, ttl: 1.8 }); fx(G, { k: 'ring', x: h.x, y: h.y, r, col: L.col, ttl: 0.9 }); fx(G, { k: 'txt', x: h.x, y: h.y, s: L.call, ttl: 1.4, col: L.col }); }
}
/** Strike `t` with the move: `n` blows of the weapon, each a weak-point hit. */
function strike(G: Battle, h: Unit, x: WInst, t: Unit, n: number, mult: number) { for (let i = 0; i < n && targetable(t); i++) shoot(G, h, x, t, { weak: true, mult }); }
function legendTick(G: Battle, h: Unit) {
  const L = h.leg!;
  if (L.cdT > 0) L.cdT -= DT;
  if (L.move === 'buster' && !L.done && h.hp < h.max * 0.12 && targetable(h)) { // the lone soldier takes the enemy with them
    L.done = true; callOut(G, h, 60); L.call = 'Self-destruct';
    for (const e of foesOf(G, h)) if (d2(e, h) < 60) for (let i = 0; i < 3 && alive(e); i++) applyDamage(G, e, 220, h, LEGW, false);
    if (G.fx) fx(G, { k: 'boom', x: h.x, y: h.y, r: 60, ttl: 1.4 });
    h.hp = 0; h.dead = true; h.kia = false; h.ejected = true; return;
  }
  if (L.t > 0) { legendHold(G, h); return; }
  if (L.cdT > 0 || h.state !== 'idle' || h.stunT > 0 || h.snT > 0 || !targetable(h)) return;
  const foes = foesOf(G, h); if (!foes.length) return;
  const near = foes.reduce((m, e) => (d2(e, h) < d2(m, h) ? e : m)), dn = d2(near, h);
  const t = h.target && targetable(h.target) && !same(h.target.side, h.side) ? h.target : near, dt = d2(t, h);
  const go = () => { L.cdT = L.cd * L.cdm; callOut(G, h); };
  switch (L.move) {
    case 'insight': if (h.underT < 1.5 && dn < 260) { go(); L.t = 6; } break;
    case 'comet': if (dt < 280) { go(); L.t = 5; L.tgt = t; L.hit = []; L.fac = 2.4; h.speed *= L.fac; h.boost *= L.fac; } break;
    case 'allrange': { const ps = h.pods.filter(p => !p.gone); if (ps.length && dt < 170) { go(); ps.forEach((p, i) => { const ang = (i * 2 * Math.PI) / ps.length, x = h.wp.find(q => q.w.id === p.w); p.x = t.x + Math.cos(ang) * 22; p.y = t.y + Math.sin(ang) * 22; if (x && targetable(t)) { shoot(G, h, x, t, { weak: true, from: p, mult: 1.4 }); if (G.fx) fx(G, { k: 'trail', x: p.x, y: p.y, x2: t.x, y2: t.y, ttl: 0.5, col: L.col }); } }); } break; }
    case 'disarm': { const ts = foes.filter(e => d2(e, h) < 230).slice(0, 6); if (ts.length) { go(); const x = gunOf(h); for (const e of ts) { if (G.fx) fx(G, { k: 'trail', x: h.x, y: h.y, x2: e.x, y2: e.y, ttl: 0.6, col: L.col }); strike(G, h, x, e, 2, 1.3); e.silT = Math.max(e.silT, 4); } } break; }
    case 'quantum': if (dt < 320) { go(); blinkTo(G, h, t); strike(G, h, meleeOf(h), t, 3, 1.25); } break;
    case 'snipe': { const x = gunOf(h); if (dt < x.w.rng + 20) { go(); if (G.fx) fx(G, { k: 'trail', x: h.x, y: h.y, x2: t.x, y2: t.y, ttl: 0.7, col: L.col }); strike(G, h, x, t, 3, 1.3); } break; }
    case 'hunt': { const prey = foes.filter(e => d2(e, h) < 320).sort((a, b) => a.hp / a.max - b.hp / b.max)[0]; if (prey) { go(); if (h.lim && h.limCd <= 0) useLimiter(G, h); blinkTo(G, h, prey, 10, false); strike(G, h, meleeOf(h), prey, 3, 1.2); const tail = h.wp.find(q => q.w.id === 'tail'); if (tail) strike(G, h, tail, prey, 2, 1); } break; }
    case 'buster': if (dt < 520) { go(); beamFireAt(G, h, { dmg: 260, range: 520, width: 24 }, Math.atan2(t.y - h.y, t.x - h.x), 0, 'Twin buster'); } break;
    case 'moongate': if (dt < 850) { go(); L.t = 3; L.tgt = t; if (G.fx) fx(G, { k: 'ring', x: h.x, y: h.y, r: 50, col: L.col, ttl: 3 }); } break;
    case 'palm': if (dt < 220) { go(); blinkTo(G, h, t, 9, false); L.t = 2.5; L.tgt = t; t.snT = Math.max(t.snT, 2.5); } break;
    case 'rush': if (dt < 280) { go(); const dx = t.x - h.x, dy = t.y - h.y, d = hyp(dx, dy) || 1, ux = dx / d, uy = dy / d, len = d + 80, x0 = h.x, y0 = h.y, m = meleeOf(h);
      for (const e of foes) { const rx = e.x - x0, ry = e.y - y0, along = rx * ux + ry * uy, off = Math.abs(rx * uy - ry * ux); if (along > 0 && along < len && off < 16 + e.rad) { strike(G, h, m, e, 2, 1.6); e.stunT = Math.max(e.stunT, 1); } }
      const nx = clamp(x0 + ux * len, 8, W - 8), ny = clamp(y0 + uy * len, 8, H - 8); if (G.fx) fx(G, { k: 'trail', x: x0, y: y0, x2: nx, y2: ny, ttl: 0.7, col: L.col }); h.x = h.tx = h.ax = nx; h.y = h.ty = h.ay = ny; } break;
    case 'boomerang': if (dt < 150) { go(); if (G.fx) fx(G, { k: 'trail', x: h.x, y: h.y, x2: t.x, y2: t.y, ttl: 0.5, col: L.col }); strike(G, h, meleeOf(h), t, 1, 1.6); t.snT = Math.max(t.snT, 1.5); L.t = 1; L.tgt = t; } break;
    case 'psywave': { const ts = foes.filter(e => d2(e, h) < 140); if (ts.length) { go(); if (G.fx) fx(G, { k: 'ring', x: h.x, y: h.y, r: 140, col: L.col, ttl: 1.2 }); for (const e of ts) { applyDamage(G, e, 110, h, LEGW, false); const dx = e.x - h.x, dy = e.y - h.y, d = hyp(dx, dy) || 1; e.x = e.tx = clamp(e.x + (dx / d) * 60, 8, W - 8); e.y = e.ty = clamp(e.y + (dy / d) * 60, 8, H - 8); e.stunT = Math.max(e.stunT, 2); e.podOffT = Math.max(e.podOffT, 8); } } break; }
    case 'beast': if (dn < 300) { go(); L.t = 10; L.fac = 1.4; h.speed *= L.fac; h.boost *= L.fac; for (const e of foes) if (e.type === 'hero' && d2(e, h) < 260) takePods(G, h, e, 10); } break;
    case 'mirror': if (h.underT < 1.5 && dn < 300) { go(); L.t = 6; } break;
    case 'raiser': if (dn < 260) { go(); L.t = 5; L.tgt = t; L.fac = 3; h.speed *= L.fac; h.boost *= L.fac; let n = 0; // the burst tears every remote pod around it apart
      for (const o of G.U) if (!same(o.side, h.side) && o.type === 'hero') for (const p of o.pods) if (!p.gone && d2(p, h) < 60) { p.gone = true; n++; if (G.fx) fx(G, { k: 'spark', x: p.x, y: p.y, r: 7, col: '#86efac', ttl: 0.4 }); }
      if (n) msg(G, `${h.name}'s burst tore ${n} pods apart`); } break;
    case 'phantom': if (h.underT < 1.5 || dn < 120) { go(); L.t = 4; L.tgt = t; } break;
    case 'moth': { const ts = foes.filter(e => d2(e, h) < 150); if (ts.length) { go(); if (G.fx) fx(G, { k: 'ring', x: h.x, y: h.y, r: 150, col: L.col, ttl: 6 }); L.t = 6; L.hit = ts.map(e => e.id); for (const e of ts) { e.silT = Math.max(e.silT, 6); e.podOffT = Math.max(e.podOffT, 6); } } break; }
  }
}
/** A move that lasts: what it does each moment, and how it ends. */
function legendHold(G: Battle, h: Unit) {
  const L = h.leg!, t = L.tgt; L.t -= DT;
  const ending = L.t <= 0;
  switch (L.move) {
    case 'comet': if (t && targetable(t)) { goTo(h, t.x, t.y); if (!L.hit.includes(t.id) && d2(h, t) < 18) { L.hit.push(t.id); strike(G, h, meleeOf(h), t, 2, 1.5); t.stunT = Math.max(t.stunT, 2); if (G.fx) fx(G, { k: 'ring', x: t.x, y: t.y, r: 20, col: L.col, ttl: 0.5 }); } } if (ending) { h.speed /= L.fac; h.boost /= L.fac; L.fac = 1; } break;
    case 'beast': for (const e of foesOf(G, h)) if (d2(e, h) < 260) e.podOffT = Math.max(e.podOffT, 0.3); if (ending) { h.speed /= L.fac; h.boost /= L.fac; L.fac = 1; } break;
    case 'moongate': h.tx = h.x; h.ty = h.y; if (ending) { const aim = t && targetable(t) ? t : foesOf(G, h)[0]; if (aim) beamFireAt(G, h, { dmg: 700, range: 900, width: 38 }, Math.atan2(aim.y - h.y, aim.x - h.x), 0, 'Moon gate'); } break;
    case 'palm': if (t && targetable(t)) { blinkTo(G, h, t, 9, false); applyDamage(G, t, (meleeOf(h).w.dmg * meleeOf(h).dmg * 1.8) * DT, h, LEGW, false); if (ending) { applyDamage(G, t, meleeOf(h).w.dmg * 3, h, LEGW, false); if (G.fx) fx(G, { k: 'boom', x: t.x, y: t.y, r: 26, ttl: 1 }); } } break;
    case 'boomerang': if (ending && t && targetable(t)) { if (G.fx) fx(G, { k: 'trail', x: t.x, y: t.y, x2: h.x, y2: h.y, ttl: 0.5, col: L.col }); strike(G, h, meleeOf(h), t, 1, 1.6); } break;
    case 'phantom': if (G.fx && G.rng.chance(DT * 4)) fx(G, { k: 'trail', x: h.x, y: h.y, x2: h.x - h.fx * 14, y2: h.y - h.fy * 14, ttl: 0.6, col: L.col }); if (ending) { const n = foesOf(G, h).sort((a, b) => d2(a, h) - d2(b, h))[0]; if (n && d2(n, h) < 160) { blinkTo(G, h, n, 9, false); strike(G, h, meleeOf(h), n, 1, 2.6); if (G.fx) fx(G, { k: 'boom', x: n.x, y: n.y, r: 22, ttl: 0.8 }); } } break;
    case 'raiser': if (ending) { h.speed /= L.fac; h.boost /= L.fac; L.fac = 1; const aim = t && targetable(t) ? t : foesOf(G, h).sort((a, b) => d2(a, h) - d2(b, h))[0];
      if (aim) { const ang = Math.atan2(aim.y - h.y, aim.x - h.x), cx0 = Math.cos(ang), cy0 = Math.sin(ang); beamFireAt(G, h, { dmg: 600, range: 600, width: 30 }, ang, 0, 'Raiser sword');
        for (const o of G.U) if (!same(o.side, h.side) && o.type === 'hero') for (const p of o.pods) { if (p.gone) continue; const rx = p.x - h.x, ry = p.y - h.y, al = rx * cx0 + ry * cy0, off = Math.abs(rx * cy0 - ry * cx0); if (al > 0 && al < 600 && off < 20) p.gone = true; } } } break;
    case 'moth': for (const e of G.U) if (L.hit.includes(e.id) && targetable(e) && d2(e, h) < 170) applyDamage(G, e, 45 * DT, h, LEGW, false); break;
  }
  if (ending) { L.t = 0; L.tgt = null; }
}

/* ---------- player orders ---------- */
const mine = (G: Battle, l: Unit[]) => l.filter(u => u.side === 0 && active(u) && (u.type === 'sq' || u.type === 'hero'));
function freed(u: Unit) { u.order = null; u.target = null; u.chase = null; u.resup = false; u.withdraw = false; u.pulled = false; u.guard = null; if (u.state === 'returning') { u.state = 'idle'; u.emergency = false; } if (u.abOn && u.ability === 'siege') u.abOn = false; }
export function orderMove(G: Battle, l: Unit[], x: number, y: number) {
  const L = mine(G, l); if (!L.length) return;
  let cx = 0, cy = 0; for (const u of L) { cx += u.x; cy += u.y; } cx /= L.length; cy /= L.length;
  const dx = x - cx, dy = y - cy, d = hyp(dx, dy);
  for (const u of L) { let ox = u.x - cx, oy = u.y - cy; const ol = hyp(ox, oy); if (ol > 90) { ox *= 90 / ol; oy *= 90 / ol; } freed(u); goTo(u, x + ox, y + oy); u.ax = u.tx; u.ay = u.ty; if (d > 5) { u.tfx = dx / d; u.tfy = dy / d; } }
  fx(G, { k: 'mark', x, y, ttl: 0.6, col: '#93c5fd' });
}
export function orderAttack(G: Battle, l: Unit[], t: Unit) { for (const u of mine(G, l)) { freed(u); u.order = { k: 'attack', t }; u.target = t; u.aiT = 0; } fx(G, { k: 'mark', x: t.x, y: t.y, ttl: 0.6, col: '#fca5a5' }); }
/** Pull single units out of the battle. They leave by their own map edge, keep their suits, and earn half XP. */
/** Shield suits in the list guard the given friendly unit: they stay between it and whatever threatens it and take the shots meant for it. */
export function orderGuard(G: Battle, l: Unit[], ward: Unit | null) { for (const u of mine(G, l)) { if (u.type !== 'hero' || u.shieldMax <= 0 || u === ward) continue; freed(u); if (ward) { u.guard = ward; u.guardT = 1e9; } } }
export function orderWithdraw(G: Battle, l: Unit[]) { for (const u of mine(G, l)) { freed(u); u.withdraw = true; u.ai = false; u.abOn = false; } }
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
      surr: u.surr || undefined, blew: u.blew || undefined, broke: u.broke?.size ? [...u.broke] : undefined, destroyed: u.type === 'hero' && u.dead, kia: u.kia, ejected: u.ejected, crashed: u.crashed, injured: u.injured || u.ejected, fled: u.gone || u.routing, eliteKia: u.eliteKia, rec: u.rec, maxHp: u.max, lastM: u.lastM, kind: u.kind, withdrew: u.withdraw && u.gone && !u.dead, pulled: u.pulled, gone: u.gone, morale: u.morale, gen: u.gen, downBy: u.downBy, rank: u.type === 'sq' ? u.sqRank : u.rank, ups: u.ups, grow: u.grow });
  }
  const lost = (s: Side) => G.U.some(u => u.type === 'ship' && u.side === s && u.hp <= 0), hp = (s: Side) => { const sh = G.U.find(u => u.type === 'ship' && u.side === s); return sh ? clamp(sh.hp / sh.max, 0, 1) : -1; };
  return { obj: G.threeWay ? { ...objProgress(G), k: G.obj!.k } : undefined, hl: G.hl.length ? G.hl : undefined, turn: G.turn, outcome: G.over?.outcome ?? 'draw', why: G.over?.why ?? '', t: G.t, units, duels: G.duels, banked: G.banked, score: G.score, shipLost: [lost(0), lost(1)], shipHp: [hp(0), hp(1)], swept: !hasForce(G, 1) };
}
