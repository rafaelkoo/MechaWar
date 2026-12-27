// Every tunable number lives here so the game can be balanced without touching logic.
// All values are first guesses for playtesting (see claude/mecha-war-battle-numbers.md).
import type { Lineage, Method, Role, Stats, VarKey, Weapon } from './types';

/** Map width in metres. 960 for every battle but the swarm battle, which is fought on a longer field; createBattle sets it from the terrain. */
export let W = 960;
export const BASE_W = 960, H = 600, DT = 0.05; // metres, 20 ticks per second
export function setMapW(w: number) { W = w; }

/** Seeded random numbers, so a battle or a mission can be replayed exactly. */
export class RNG {
  s: number;
  constructor(seed: number) { this.s = (seed | 0) || 1; }
  next(): number { this.s = (this.s + 0x6d2b79f5) | 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  int(n: number): number { return Math.floor(this.next() * n); }
  range(a: number, b: number): number { return a + this.next() * (b - a); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(a: readonly T[]): T { return a[this.int(a.length)]; }
}

/** Stat-vs-stat contest: the gap between attack and defence scores gives the chance (1%..99%). */
export const curve = (gap: number): number => Math.min(0.99, Math.max(0.01, 1 / (1 + Math.exp(-gap / 2))));
/** What kind of human a pilot is, by their Reaction unless set: the type decides how they look when they get out of the way of a shot. */
export const HUMAN = {
  names: ['Natural', 'Enhanced', 'Coordinator', 'Awakened', 'Innovator', 'True Innovator'],
  /** The Reaction a pilot needs for each type (Natural below the first). */ at: [11, 13, 15, 17, 20],
  dodge: ['Swerve', 'Forced turn', 'Reflex roll', 'Foresight', 'Read through', 'Quantum shift'],
  how: ['moves out of the line in time, by plain skill', 'yanks the suit aside harder than a body should take', 'rolls clear on reflexes no ordinary pilot has', 'is already moving before the shot is fired', 'barely moves: they read where the shot will go and let it pass', 'fades out as a shot lands and appears somewhere else'],
  /** Each type's specialty and what its three levels do (shown on the Upgrades screen and the new-campaign form). */
  spec: ['Grit', 'Boosted', 'Focus burst', 'Sense', 'Quantum brainwaves', 'Quantum system'],
  lv: [
    ['Deed and level points +25%; a bad mood never lowers attack or defence.', 'Points +35%.', 'Points +50%, and once a battle a killing blow leaves them on 1 health.'],
    ['Reaction +2; Focus is spent 30% faster; below 25% health they lose control (attack +3, defence −3).', 'Reaction +3; Focus 20% faster.', 'Reaction +4; Focus 10% faster; control kept (attack +3, defence −1).'],
    ['Once a battle at 30% health: Focus full, attack +2 for 10 s.', '15 s, attack +2 and defence +2.', '20 s, twice a battle; weapons 30% faster and every hit jams the target\'s weapon 2 s.'],
    ['Defence +2 against shots from beyond their sight; their pods hit 20% harder; +2 to shoot pods down.', 'Pods 35% harder; their own pods +2 harder to shoot down.', 'Once a battle at 30% health a psycho wave (140 m: thrown back, stunned 2 s, pods stopped 8 s), taking over the pods of any pilot there with lower Reaction.'],
    ['Weak-point hits +15%; lock-on weapons −2 to hit them.', 'Weak-point hits +25%; friendly aces within 120 m defence +1.', 'Half damage from area weapons and legends\' moves.'],
    ['Quantum shift every 8 s (a landing hit misses; they reappear 42 m aside).', 'Every 6 s; enemy weak-point chance halved.', 'Every 4 s; once a battle a field 120 m round where no enemy fires for 6 s.'],
  ],
  /** Upgrade prices: unlocking each type (Natural is open), and each specialty's levels 2 and 3 (level 1 comes with the type). */ unlock: [0, 8, 14, 22, 32, 45], specCost: [10, 16],
};
/** True Innovators: once every `cd` s a shot that would land finds nothing; the suit reappears `dist` m to the side. */
export const QUANTUM = { cd: [8, 6, 4], dist: 42 };
/** Type specialties in numbers (see `HUMAN.lv`). */
export const TYPE = { grit: [0.25, 0.35, 0.5], boostRe: [2, 3, 4], boostFocus: [1.3, 1.2, 1.1], wild: 0.25, burstAt: 0.3, burstT: [10, 15, 20], podDmg: [1.2, 1.35, 1.35], podMul: 2, weak: [0.15, 0.25, 0.25], innAura: 120, psyR: 140, fieldR: 120, fieldT: 6 };
export const humanOf = (re: number) => HUMAN.at.filter(x => re >= x).length;
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

export const FRAMES = {
  L: { hp: 110, arm: 2, tier: 1, walk: 20, mob: 3 },
  M: { hp: 170, arm: 5, tier: 2, walk: 16, mob: 1 },
  H: { hp: 250, arm: 9, tier: 3, walk: 11, mob: -1 },
} as const;

const w = (id: string, n: string, dmg: number, rof: number, att: number, prec: number, rng: number, ammo: number, heat: number, method: Method, col: string, wt: number, en: number, price: number, x: Partial<Weapon> = {}): Weapon =>
  ({ id, n, dmg, rof, att, prec, rng, ammo, heat, method, col, wt, en, price, ...x });
export const WEAPONS: Record<string, Weapon> = {
  mg: w('mg', 'Machine gun', 9, 5, -2, -4, 30, 600, 0.5, 'rifle', '#fde68a', 8, 2, 2000),
  gat: w('gat', 'Gatling', 10, 8, -2, -4, 30, 1000, 0.5, 'rifle', '#fde68a', 20, 4, 4000),
  rifle: w('rifle', 'Beam rifle', 30, 0.8, 2, 0, 40, 60, 3, 'rifle', '#f472b6', 10, 12, 4000),
  bazooka: w('bazooka', 'Bazooka', 60, 0.3, 0, -2, 35, 20, 2, 'artillery', '#fb923c', 16, 3, 4000, { blast: 5 }),
  snp: w('snp', 'Sniper rifle', 70, 0.25, 1, 3, 150, 30, 4, 'sniper', '#67e8f9', 14, 10, 5000, { still: true }),
  // Lock-on weapons: every salvo is shared out between all the targets the pilot can hold a lock on (see locks() in sim/battle.ts). `focus` is what each lock after the first costs per firing.
  missile: w('missile', 'Missile pod', 20, 0.125, 3, -2, 80, 8, 6, 'artillery', '#fdba74', 14, 8, 5000, { salvo: 6, lock: true, focus: 2 }),
  mlr: w('mlr', 'Lock-on launcher', 18, 0.25, 2, -2, 90, 30, 4, 'artillery', '#fdba74', 14, 10, 5000, { salvo: 4, lock: true, focus: 2 }),
  drone: w('drone', 'Remote drones', 7, 1.2, 1, 0, 90, Infinity, 0.3, 'rifle', '#a5f3fc', 0, 0, 0, { lock: true, focus: 1, pods: 4 }),
  // Later-generation remote weapons. Blade drones hit hard but must get close; beam drones reach far; the tail blade is one heavy strike at one target.
  fang: w('fang', 'Blade drones', 15, 1.2, 2, 0, 55, Infinity, 0.3, 'rifle', '#fca5a5', 0, 0, 0, { lock: true, focus: 1, pods: 6 }),
  bit: w('bit', 'Beam drones', 10, 1.2, 2, 0, 130, Infinity, 0.3, 'rifle', '#c4b5fd', 0, 0, 0, { lock: true, focus: 1, pods: 6 }),
  // More remote weapons (16 Dec). Names are original; the ideas come from the series' logic.
  wire: w('wire', 'Wired claws', 20, 0.8, 2, 1, 40, Infinity, 0.3, 'rifle', '#fcd34d', 0, 0, 0, { lock: true, focus: 1, pods: 2, snare: 1.5 }),
  burst: w('burst', 'Burst drones', 70, 0.5, 3, 0, 100, 6, 0.5, 'artillery', '#fb923c', 0, 0, 0, { lock: true, focus: 1, pods: 6, spend: true, blast: 12 }),
  volley: w('volley', 'Volley pods', 8, 2, 1, 0, 110, Infinity, 0.3, 'rifle', '#93c5fd', 0, 0, 0, { lock: true, focus: 1, pods: 8, volley: 12 }),
  fin: w('fin', 'Fin pods', 11, 1, 2, 0, 110, Infinity, 0.3, 'rifle', '#f0abfc', 0, 0, 0, { lock: true, focus: 1, pods: 6 }),
  sword: w('sword', 'Sword pods', 25, 1, 2, 2, 70, Infinity, 0.4, 'rifle', '#86efac', 0, 0, 0, { lock: true, focus: 1, pods: 6, ap: 2 }),
  lbc: w('lbc', 'Long beam cannon', 80, 0.12, 2, 2, 260, 12, 6, 'sniper', '#e0f2fe', 22, 18, 30000, { pierce: 8 }),
  tail: w('tail', 'Tail blade', 34, 0.6, 3, 0, 45, Infinity, 0.3, 'rifle', '#fcd34d', 0, 0, 0),
  art: w('art', 'Artillery cannon', 50, 0.2, 0, -4, 120, 30, 5, 'artillery', '#fb923c', 26, 4, 5000, { min: 40, blast: 10, indirect: true }),
  saber: w('saber', 'Beam saber', 45, 1, 0, 2, 5, Infinity, 2, 'melee', '#f9a8d4', 4, 8, 3000, { melee: true }),
  axe: w('axe', 'Heat axe', 55, 0.8, 0, 2, 5, Infinity, 3, 'melee', '#fca5a5', 8, 5, 3000, { melee: true, ap: 3 }),
  claw: w('claw', 'Rending claws', 38, 1.6, 1, 3, 5, Infinity, 2, 'melee', '#fca5a5', 6, 10, 9000, { melee: true }),
  knife: w('knife', 'Knife', 27, 1, 0, 2, 5, Infinity, 1, 'melee', '#e5e7eb', 0, 0, 500, { melee: true }), // weighs nothing: every suit carries one
  gsw: w('gsw', 'Great sword', 95, 0.5, 0, 1, 7, Infinity, 4, 'melee', '#cbd5e1', 16, 0, 12000, { melee: true, ap: 4, cleave: 3, two: true }),
  // Five hand weapons added 27 Dec: something for close range, and hand weapons for Gen 6 to 8.
  sct: w('sct', 'Scatter cannon', 30, 0.7, 2, -4, 32, 40, 3, 'rifle', '#fdba74', 12, 4, 5000, { salvo: 4, near: 14, ap: 4, d: 'four slugs a shot, strongest within 14 m' }),
  lnc: w('lnc', 'Beam lance', 54, 0.7, 1, 2, 12, Infinity, 3, 'melee', '#a5f3fc', 12, 14, 14000, { melee: true, two: true, charge: 1.5, d: 'long reach, and 50% harder on a dash' }),
  whp: w('whp', 'Heat whip', 26, 1, 2, 0, 15, Infinity, 2, 'melee', '#fb923c', 6, 10, 24000, { melee: true, maim: 0.12, d: 'one hit in eight wrecks an arm' }),
  rlg: w('rlg', 'Rail cannon', 120, 0.16, 2, 3, 170, 14, 7, 'sniper', '#e2e8f0', 26, 16, 45000, { ap: 8, two: true, d: 'solid shot, goes through heavy armour, cannot be reflected' }),
  twn: w('twn', 'Twin beam rifle', 38, 0.7, 2, 1, 110, 50, 4, 'rifle', '#f0abfc', 18, 20, 60000, { two: true, beam: true, split: true, d: 'shoots two enemies at once' }),
};
/** What a scatter shot still does at the end of its range. */
export const FAR_SHOT = 0.35;
for (const id of ['rifle', 'drone', 'bit', 'fin', 'volley', 'lbc']) WEAPONS[id].beam = true;
for (const id of ['snp', 'lbc', 'art']) WEAPONS[id].two = true; // these need both hands // beams: a mirror armour can turn them back

/**
 * Mothership parts, Mk 1 to 3, bought in the Factory. hull: health and armour. guns: close-defence guns (damage per shot, reach).
 * beam: the main cannon, a line `width` m wide and `range` m long every `cd` s, `dmg` to every suit in it (friendly suits in it take `friend` of that).
 * engine: speed in m/s. hangar: aces that can land at once. Upkeep rises by `upkeep` a week for every Mk above the first.
 */
export const SHIP_PARTS = {
  hull: [null, { hp: 3000, arm: 12, price: 0 }, { hp: 4500, arm: 14, price: 40000 }, { hp: 6500, arm: 16, price: 90000 }],
  guns: [null, { dmg: 4, rng: 60, price: 0 }, { dmg: 6, rng: 75, price: 30000 }, { dmg: 9, rng: 90, price: 70000 }],
  beam: [null, { dmg: 400, cd: 150, range: 420, width: 22, price: 0 }, { dmg: 700, cd: 130, range: 480, width: 26, price: 60000 }, { dmg: 1100, cd: 110, range: 540, width: 30, price: 130000 }],
  engine: [null, { speed: 6, price: 0 }, { speed: 9, price: 35000 }, { speed: 12, price: 80000 }],
  hangar: [null, { slots: 4, price: 0 }, { slots: 5, price: 30000 }, { slots: 6, price: 70000 }],
} as const;
export type ShipKey = keyof typeof SHIP_PARTS;
export const SHIP_KEYS = Object.keys(SHIP_PARTS) as ShipKey[];
export const SHIP_NAMES: Record<ShipKey, string> = { hull: 'Hull', guns: 'Defence guns', beam: 'Main cannon', engine: 'Engines', hangar: 'Hangar' };
export const SHIP_RULES = { first: 45, friend: 0.3, aiMin: 10, upkeep: 400, repairBase: 15000, repairShare: 0.2 };
export interface ShipSpec { /** The parts' Mk, for drawing. */ lv?: Record<ShipKey, number>; hp: number; arm: number; aaDmg: number; aaRng: number; beam: { dmg: number; cd: number; range: number; width: number } | null; speed: number; slots: number }
/** What a mothership with these parts can do. */
export function shipSpecOf(p: Record<ShipKey, number>): ShipSpec {
  const P = SHIP_PARTS, g = (k: ShipKey) => Math.max(0, Math.min(3, p[k] ?? 1));
  const hull = P.hull[g('hull') || 1]!, guns = P.guns[g('guns') || 1]!, beam = g('beam') ? P.beam[g('beam')]! : null;
  return { lv: { hull: g('hull') || 1, guns: g('guns') || 1, beam: g('beam'), engine: g('engine') || 1, hangar: g('hangar') || 1 }, hp: hull.hp, arm: hull.arm, aaDmg: guns.dmg, aaRng: guns.rng, beam: beam ? { dmg: beam.dmg, cd: beam.cd, range: beam.range, width: beam.width } : null, speed: P.engine[g('engine') || 1]!.speed, slots: P.hangar[g('hangar') || 1]!.slots };
}
export const HERO_WEAPONS = ['rifle', 'mg', 'gat', 'sct', 'bazooka', 'snp', 'art', 'mlr', 'lbc', 'rlg', 'twn', 'saber', 'axe', 'claw', 'lnc', 'whp', 'gsw'];
/** What can go in the melee slot. */
export const HERO_MELEE = ['knife', 'saber', 'axe', 'claw', 'lnc', 'whp', 'gsw'];
/** Seconds to put one hand weapon away and draw another; a two-handed blade takes longer. */
/** A shooter kites a blade: it boosts away facing it, guns firing, from `near` metres, and draws the knife only within the blade's reach + `caught`. A blade pilot boosts after a target that runs. */
export const KITE = { near: 60, caught: 4, step: 70 };
export const HANDS = { swap: 0.6, heavy: 1.2 };
/**
 * Part damage. A weak-point hit lands on a part; on an ace `hits` such hits break it for the rest of the battle, on a squad suit one does.
 * Head: attack −`headAtt`, sight ×`sight`. Arm: the weapon in that hand (a two-handed weapon needs both arms). Legs: speed ×`legs`, no dash. Backpack: pods and backpack weapons.
 * Cockpit (aimed only by a pilot who goes for the kill): damage ×`cock`, `hurt` chance the pilot is hurt. A unit with nothing left to fight with surrenders, or blows itself up (`blast` within `blastR` m).
 */
export const PARTS_HIT = { sqBreak: 0.25, anyPart: 0.15, hits: 2, headAtt: 3, sight: 0.5, legs: 0.6, cock: 2, hurt: 0.3, sqHead: 1, blast: 260, blastR: 40 };
export type Intent = 'disable' | 'kill' | 'any';
/** Blade pods in flight: speed (m/s), how close a pass must come to land its blows, and how far each new pass turns (radians). */
export const BLADE = { speed: 260, hit: 7, turn: 2.2 };
/**
 * Suit traits: from Gen 8 a custom suit has one of its own, Gen 9 two, Gen 10 three (`GEN - 7`). Original names; the ideas come from how the series tunes its late machines.
 * They can be drawn again for money, once a week (once after each mission): `TRAIT_ROLL` × (gen − 7).
 */
export const SUIT_TRAITS: Record<string, { n: string; d: string }> = {
  grip: { n: 'One-hand grip', d: 'Two-handed weapons are held in one hand, so the other hand stays free.' },
  barrel: { n: 'Long-barrel tuning', d: 'Sniper rifles, long beam cannons and artillery hit 25% harder.' },
  capacitor: { n: 'Beam capacitor', d: 'Beam weapons hit 15% harder.' },
  edge: { n: 'Edge frame', d: 'Melee weapons hit 25% harder.' },
  feed: { n: 'Belt feed', d: 'Guns that fire solid rounds fire 20% faster.' },
  vernier: { n: 'Extra verniers', d: 'Boost 20% faster.' },
  layered: { n: 'Layered armour', d: 'Armour +3.' },
  coolant: { n: 'Coolant loop', d: 'Builds up 30% less heat.' },
  bulwark: { n: 'Reinforced shield', d: 'A shield holds 100 more.' },
  sensors: { n: 'Long-range sensors', d: 'Sight +30%; weak-point hit chance +5%.' },
  psyframe: { n: 'Psycho-reactive frame', d: 'Defence +1; its pods are harder to shoot down (+2).' },
  light: { n: 'Lightweight frame', d: 'Mobility +2.' },
  overclock: { n: 'Overdrive extension', d: 'Overdrive lasts 50% longer.' },
  coating: { n: 'Anti-beam coating', d: 'Takes 20% less damage from beam weapons.' },
  bay: { n: 'Extra pod bay', d: 'Each pod weapon launches 2 more pods.' },
  quick: { n: 'Quick-change arms', d: 'Switching weapons takes a third of the time.' },
};
export const TRAIT_KEYS = Object.keys(SUIT_TRAITS), TRAIT_ROLL = 20000;
/**
 * Weapon research by the shop, kept between runs: weapon parts picked up from destroyed enemies are sold to the shop's workshop.
 * `mk2`/`mk3` parts sold of one weapon put its Mk II / Mk III on sale every week from then on. Each destroyed enemy squad suit leaves its weapon's parts
 * `squad` of the time, a destroyed enemy ace `ace` parts of each weapon it carried. A part sells for `pay`. Once researched, a dropped part comes as a whole weapon
 * `whole` of the time for each level researched.
 */
export const WRES = { mk2: 20, mk3: 60, squad: 0.12, ace: 2, pay: 200, whole: 0.08 };
/** How many traits a suit of this generation carries. */
export const traitCount = (gen: number) => Math.max(0, Math.min(3, gen - 7));
export const SHIP = {
  hp: 3000, arm: 12, slots: 4, heavyFireUnits: 3, heavyFireWindow: 5, rest: 20, hardRest: 40, slotBlock: 30, restHeal: 0.3, resupply: 55,
  aa: w('aa', 'AA guns', 4, 5, 0, -4, 60, Infinity, 0, 'rifle', '#fde68a', 0, 0, 0, { fixed: 5 }),
  cannon: w('can', 'Main cannon', 80, 1 / 6, 0, -4, 200, Infinity, 0, 'artillery', '#fb923c', 0, 0, 0, { fixed: 4, min: 60, blast: 15, indirect: true }),
};
export const TURRET = { hp: 200, arm: 3, gun: w('tur', 'Turret gun', 10, 6, 0, -4, 50, Infinity, 0, 'rifle', '#fde68a', 0, 0, 0, { fixed: 5 }) };

export interface Variant { name: string; role: Role; fr: 'L' | 'M' | 'H'; w: string[]; shield?: boolean; armB?: number; repair?: number; price: number }
export const VARIANTS: Record<VarKey, Variant> = {
  A: { name: 'Assault', role: 'assault', fr: 'M', w: ['mg', 'knife'], price: 4000 },
  M: { name: 'Melee', role: 'melee', fr: 'M', w: ['axe'], shield: true, price: 4500 },
  H: { name: 'Heavy', role: 'heavy', fr: 'H', w: ['gat'], armB: 3, price: 6000 },
  S: { name: 'Sniper', role: 'sniper', fr: 'L', w: ['snp'], price: 6000 },
  B: { name: 'Artillery', role: 'artillery', fr: 'H', w: ['art'], price: 7000 },
  T: { name: 'Support', role: 'support', fr: 'M', w: ['mg'], repair: 3, price: 5500 },
};
/** Mass-produced generations: researching one upgrades every squad of that type. */
/** Mass-produced squad suits by generation. Gen 4 to 6 open with the Mass-production line upgrade between runs, and are still researched in each run. */
export const MASS_GEN = [null, { hp: 1, arm: 0, dmg: 1, st: 0 }, { hp: 1.2, arm: 1, dmg: 1.1, st: 0 }, { hp: 1.4, arm: 2, dmg: 1.2, st: 1 }, { hp: 1.6, arm: 3, dmg: 1.3, st: 1 }, { hp: 1.8, arm: 4, dmg: 1.4, st: 2 }, { hp: 2, arm: 5, dmg: 1.5, st: 2 }] as const;
/** The highest squad generation there is. */
export const SQ_GEN_MAX = MASS_GEN.length - 1;
export const VAR_KEYS: VarKey[] = ['A', 'M', 'H', 'S', 'B', 'T'];
export const COUNTER: Record<string, string[]> = {
  melee: ['sniper', 'artillery'], assault: ['melee'], heavy: ['assault'], sniper: ['heavy', 'artillery'], artillery: ['heavy', 'assault'], support: [], ace: [],
};

/* ---------- custom suits ---------- */
export interface Frame { n: string; hp: number; arm: number; tier: number; mob: number; walk: number; boost: number; wl: number; req: number; sight: number; ability: string | null; abName: string; light: boolean }
export const LINEAGES: Record<Lineage, Frame> = {
  general: { n: 'General', hp: 240, arm: 4, tier: 2, mob: 3, walk: 20, boost: 36, wl: 75, req: 4, sight: 90, ability: null, abName: '', light: false },
  blade: { n: 'Blade', hp: 215, arm: 3, tier: 1, mob: 4, walk: 24, boost: 44, wl: 60, req: 6, sight: 90, ability: 'dash', abName: 'Dash strike', light: true },
  marksman: { n: 'Marksman', hp: 190, arm: 3, tier: 1, mob: 3, walk: 20, boost: 36, wl: 65, req: 5, sight: 130, ability: 'overwatch', abName: 'Overwatch', light: false },
  raider: { n: 'Raider', hp: 205, arm: 3, tier: 1, mob: 4, walk: 26, boost: 48, wl: 60, req: 6, sight: 100, ability: 'transform', abName: 'Transform', light: true },
  fortress: { n: 'Fortress', hp: 400, arm: 9, tier: 3, mob: -1, walk: 12, boost: 22, wl: 130, req: 3, sight: 90, ability: 'siege', abName: 'Siege mode', light: false },
  multilock: { n: 'Multi-lock', hp: 205, arm: 3, tier: 1, mob: 4, walk: 22, boost: 42, wl: 65, req: 6, sight: 100, ability: 'burst', abName: 'Full burst', light: true },
};
export const LINEAGE_KEYS = Object.keys(LINEAGES) as Lineage[];
export const GEN = [null, { hp: 1, mob: 0, arm: 0, wl: 0, req: 0, value: 12000 }, { hp: 1.2, mob: 1, arm: 2, wl: 10, req: 2, value: 25000 }, { hp: 1.45, mob: 2, arm: 4, wl: 20, req: 3, value: 60000 },
  // Gen 4 and 5 exist only once they are unlocked between runs (the Machine generation upgrade). They carry the gear in GEAR_GEN.
  { hp: 1.75, mob: 3, arm: 6, wl: 30, req: 4, value: 110000 }, { hp: 2.1, mob: 4, arm: 8, wl: 40, req: 5, value: 180000 },
  // Gen 6 and later also need a war level won: Gen 5+N opens once war level N has been won. Gen 6 carries the Limiter release.
  { hp: 2.45, mob: 5, arm: 10, wl: 50, req: 6, value: 260000 },
  // Gen 7 to 10: one new system each. The Piloting they need stops rising at +6, so a pilot's stat limit can keep up.
  { hp: 2.8, mob: 5, arm: 11, wl: 60, req: 6, value: 340000 }, { hp: 3.15, mob: 6, arm: 12, wl: 70, req: 6, value: 430000 },
  { hp: 3.5, mob: 6, arm: 13, wl: 80, req: 6, value: 530000 }, { hp: 3.9, mob: 7, arm: 14, wl: 90, req: 6, value: 650000 }] as const;
/** The newest generation the game has. */
export const GEN_MAX = GEN.length - 1;
/**
 * Limiter release (Gen 6 and later): for `t` seconds attack +att, defence +def, melee damage ×melee, other damage ×shot, speed ×speed and no heat;
 * then for `after` seconds the suit is spent: attack −xAtt, defence −xDef, speed ×xSpeed. Once per `cd` seconds, counted from the start.
 */
/** Overdrive (Gen 7): for `t` s speed ×speed, rate of fire ×rof, defence +def, no heat; then Focus drops to `focus` of its pool and speed is ×xSpeed for `after` s. */
export const OVERDRIVE = { gen: 7, t: 10, cd: 60, speed: 1.8, rof: 1.5, def: 4, after: 6, xSpeed: 0.8, focus: 0.3,
  /** Gen 10 runs it at full power: longer, weapons fire `rof` × as fast instead, and lock-on weapons hold `locks` more targets (above the usual limit). */
  top: { gen: 10, t: 15, rof: 3, locks: 6 },
  /** Each generation from 7 runs it harder: seconds on, speed, rate of fire, defence, lock-on targets added, seconds slowed after, seconds between uses. */
  lv: {
    7: { t: 10, speed: 1.8, rof: 1.5, def: 4, locks: 0, after: 6, cd: 60 },
    8: { t: 12, speed: 1.9, rof: 1.75, def: 5, locks: 1, after: 5, cd: 55 },
    9: { t: 14, speed: 2.0, rof: 2.25, def: 6, locks: 3, after: 4, cd: 50 },
    10: { t: 15, speed: 2.1, rof: 3, def: 7, locks: 6, after: 3, cd: 45 },
  } as Record<number, { t: number; speed: number; rof: number; def: number; locks: number; after: number; cd: number }> };
/** The overdrive a suit of this generation runs (Gen 7 to 10). */
export const odOf = (gen: number) => OVERDRIVE.lv[Math.max(7, Math.min(10, gen))];
/** Neural link (Gen 8, always on): attack and defence +1 above `steps[0]` of the Focus pool, +2 above `steps[1]`. */
export const NEURAL = { gen: 8, steps: [0.5, 0.8] };
/** Awakening (Gen 9): once a battle, on its own when the suit falls below `hp` of its health: Focus refilled, attack +att and defence +def for `t` s. */
export const AWAKEN = { gen: 9, hp: 0.4, t: 20, att: 3, def: 3 };
/** Resonance field (Gen 10): once a battle, for `t` s within `rad` m of the suit: no ranged shot hits a friendly unit, and enemy units cannot fire. */
export const RESONANCE = { gen: 10, t: 8, rad: 60 };
/**
 * The swarm battle (main menu): every ace ever kept, plus a fixed army of veteran squads, against endless waves of light, fearless swarm units.
 * The core is sealed until `openAt` swarm suits have been destroyed. Then win by keeping an ace at the core (within `coreR` + `reach` m) for `need` seconds; lose if the mothership falls, the army is gone, or `limit` seconds pass.
 * Waves: the first at `first` s, then every `every` s; `base` + `grow` × wave squads (at most `perWave`), never more than `maxAlive` swarm squads at once,
 * rank +1 every `rankEvery` waves and a generation every `genEvery`. Swarm suits have `hp` of an ordinary suit's health and move `speed` × as fast.
 * `army`: the squads that fly with the aces, whatever the number of aces (like the film: a mass fleet around a few named machines). The AI sends `breaker` in once the core is open.
 */
export const SWARM = { w: 1800, shipHp: 9000, openAt: 1200, need: 15, reach: 22, limit: 900, coreHp: 40000, coreArm: 6, coreR: 46, first: 8, every: 15, base: 10, grow: 3, perWave: 24, maxAlive: 50, rankEvery: 2, genEvery: 3, hp: 0.7, speed: 1.35,
  army: { A: 6, M: 2, H: 3, S: 2, B: 1, T: 2 } as Record<string, number>, rank: 3, gen: 3,
  /** The swarm grows with the aces you bring: past `aces` aces, every wave and the most alive grow in step (up to `cntMax` times), beyond that each swarm suit gets tougher (by the square root of the rest), and the kills that open the core grow by (aces ÷ `aces`) to the power `openExp`. */
  aces: 6, cntMax: 2, openExp: 0.75 };
/**
 * Assimilation in the swarm battle. A swarm strike does only `dmg` of its damage to a unit (it takes over rather than destroys); one that lands adds `hit` (an ace) or `sqHit` (a squad) to the target's infection, unless a shield
 * that is still up faces it (a barrier faces every side). Once infected it spreads by `spread` a second. A unit of yours striking the swarm in melee
 * catches `melee`. Support squads within `purgeR` m clean `purge` a second. At 100 the unit turns: it fights for the swarm.
 * An ace can cut away the infected parts: infection −`cut`, health −`cutHp` of the suit. From `selfAt` a unit can self-destruct: every enemy within
 * `blastR` m takes `blastDmg` five times. The AI cuts away at `aiCut` and self-destructs at `aiSelf` with the swarm within `blastR` m.
 */
/** `res`: an ace's suit above Gen 3 shakes infection off better: everything that adds to its infection is cut by `res` a generation above 3, down to `resMin` of it (Gen 8: half, Gen 10: 30%). */
export const INFECT = { res: 0.1, resMin: 0.3, dmg: 0.35, hit: 6, sqHit: 3, spread: 0.5, melee: 0.8, purgeR: 45, purge: 3, cut: 60, cutHp: 0.25, selfAt: 50, blastR: 55, blastDmg: 500, aiCut: 55, aiSelf: 85 };
/**
 * Sweep beam (Gen 10 only, the one weapon that clears the swarm by the hundred): every `cd` s a beam `width` m wide and `range` m long from the suit,
 * aimed where it crosses the most enemy suits; everything of the enemy in it is destroyed, friendly units in it lose `friend` of their health.
 * The AI fires it at `aiMin` enemy suits or more.
 */
export const SWEEP = { gen: 10, cd: 35, width: 30, range: 460, friend: 0.3, aiMin: 10 };
export const LIMITER = { t: 12, after: 8, cd: 45, att: 3, def: 2, melee: 1.4, shot: 1.15, speed: 1.3, xAtt: 1, xDef: 3, xSpeed: 0.7 };
/** Gear that only a suit of this generation or later can carry. Keys are backpack ids and weapon ids. */
export const GEAR_GEN: Record<string, number> = { gsw: 4, lnc: 4, whp: 6, rlg: 7, twn: 8, fng: 4, grd: 4, claw: 4, bit: 5, tal: 5, wir: 4, bom: 5, lbc: 5, vol: 6, fin: 6, swd: 7, map: 8, sat: 9 };
/** The remote weapon each backpack carries. */
export const BP_REMOTE: Record<string, string> = { drn: 'drone', fng: 'fang', bit: 'bit', tal: 'tail', wir: 'wire', bom: 'burst', vol: 'volley', fin: 'fin', swd: 'sword' };
/** Fin pods close into a barrier round the suit when it is hit hard: `hp` it takes, for `t` s, every `cd` s; it closes when hit below `at` of full health. */
export const FIN = { hp: 220, t: 6, cd: 25, at: 0.75 };
/** MAP launcher (Gen 8): a shell that bursts over the spot with the most enemies within `range`; everything within `rad` takes `dmg`, your own `friend` of it. Ready after `first` s, then every `cd` s, `uses` a battle. The AI fires at `aiMin` enemy units or more. */
export const MAP = { range: 300, rad: 60, dmg: 220, friend: 0.3, first: 30, cd: 60, uses: 2, aiMin: 4 };
/** Satellite cannon (Gen 9): once a battle; the suit stands still for `charge` s, then one beam `width` m wide and `range` m long. The AI fires at `aiMin` enemy suits in the line. */
export const SAT = { charge: 6, range: 1000, width: 40, dmg: 1500, friend: 0.3, first: 40, aiMin: 8 };
/**
 * War levels. Winning the final battle at one level opens the next; the player picks the level when a campaign starts. Index = level, 0 is the ordinary war.
 * aces: enemy aces already in the field in week 1. aceGen / aceParts / aceStat: the suit generation, part mark and extra stat points of every enemy ace.
 * thirdGen: the same for the third force. sqGen: generations added to every enemy squad (squads stop at Gen 3). count: more enemy squads, as a share per level.
 * Measured with a bot: a higher squad rank or Gen 5 aces one level earlier each turn a level into a wall, so the steps are kept this small.
 * perMission: more enemy aces allowed in one contract. pts: more run points, as a share per level.
 */
export const WAR = { max: 5, aces: [0, 1, 1, 2, 2, 2], aceGen: [1, 2, 3, 4, 4, 5], aceParts: [1, 2, 3, 3, 3, 3], aceStat: [0, 1, 2, 2, 3, 3], thirdGen: [3, 4, 4, 4, 5, 5], sqGen: [0, 1, 1, 3, 3, 4], sqTop: [3, 3, 3, 4, 4, 5], armTop: [3, 3, 4, 4, 5, 5], salvage: 0.15, count: 0.05, perMission: [0, 0, 0, 1, 1, 1], pts: 0.15 } as const;
export const PARTS = {
  head: [null, { acc: 0, sight: 0, wt: 4, en: 4, price: 0 }, { acc: 1, sight: 15, wt: 5, en: 8, price: 6000 }, { acc: 2, sight: 30, wt: 6, en: 12, price: 14000 }, { acc: 3, sight: 45, wt: 7, en: 16, price: 26000 }, { acc: 4, sight: 60, wt: 8, en: 20, price: 45000 }],
  gen: [null, { budget: 40, arm: 0, wt: 10, price: 0 }, { budget: 55, arm: 1, wt: 12, price: 7000 }, { budget: 70, arm: 2, wt: 14, price: 16000 }, { budget: 85, arm: 3, wt: 16, price: 30000 }, { budget: 100, arm: 4, wt: 18, price: 50000 }],
  legs: [null, { mob: 0, spd: 1, req: 0, wt: 10, en: 4, price: 0 }, { mob: 1, spd: 1.1, req: 1, wt: 9, en: 8, price: 6000 }, { mob: 2, spd: 1.2, req: 2, wt: 8, en: 12, price: 14000 }, { mob: 3, spd: 1.3, req: 3, wt: 7, en: 16, price: 26000 }, { mob: 4, spd: 1.4, req: 4, wt: 6, en: 20, price: 45000 }],
} as const;
export const BACKPACKS: Record<string, { n: string; wt: number; en: number; price: number; d: string }> = {
  thr: { n: 'Extra thrusters', wt: 8, en: 10, price: 8000, d: 'boost ×1.2, mobility +1, piloting requirement +1' },
  mis: { n: 'Missile pod', wt: 14, en: 8, price: 9000, d: 'adds a missile salvo that is shared out between every target the pilot has locked' },
  drn: { n: 'Drone rack', wt: 12, en: 22, price: 30000, d: 'remote drones that each work on their own locked target without pause. Draws a lot of power: needs a better generator' },
  shd: { n: 'Heavy shield', wt: 16, en: 2, price: 7000, d: '+2 defence and +3 armour against hits from the front. The shield itself takes 160 damage before it breaks. Lets the suit guard an ally' },
  rep: { n: 'Repair module', wt: 10, en: 12, price: 9000, d: 'repairs 2 HP per second' },
  fng: { n: 'Blade drone rack', wt: 14, en: 26, price: 45000, d: 'remote blades that cut at every locked target within 55 m, almost twice as hard as ordinary drones. Gen 4 suits and later' },
  grd: { n: 'Barrier drones', wt: 12, en: 20, price: 40000, d: 'a shield that covers the suit from every side: +2 defence, +3 armour, and it takes 160 damage before it breaks. Lets the suit guard an ally. Gen 4 suits and later' },
  bit: { n: 'Beam drone rack', wt: 14, en: 30, price: 70000, d: 'remote beam guns that reach every locked target out to 130 m. Gen 5 suits only' },
  tal: { n: 'Tail blade', wt: 10, en: 16, price: 60000, d: 'a blade on a cable that strikes one target within 45 m on its own, very hard. Gen 5 suits only' },
  wir: { n: 'Wired claw pods', wt: 12, en: 14, price: 38000, d: 'two claws on cables that strike targets within 40 m from the side and hold them in place for 1.5 s. Gen 4 suits and later' },
  bom: { n: 'Burst drone rack', wt: 12, en: 12, price: 42000, d: 'six one-use drones that fly into a target and blow up (70 to it, and a blast around it). Refilled every battle. Gen 5 suits and later' },
  vol: { n: 'Volley pod rack', wt: 16, en: 30, price: 80000, d: 'eight small gun pods spread over every locked target; every 12 s all eight fire together at one target. Gen 6 suits and later' },
  fin: { n: 'Fin pod rack', wt: 16, en: 30, price: 85000, d: 'six fin-shaped beam pods. When the suit is hit hard they close round it into a barrier that takes 220 damage for 6 s (every 25 s). Gen 6 suits and later' },
  swd: { n: 'Sword pod rack', wt: 16, en: 32, price: 95000, d: 'six sword-shaped pods that cut targets within 70 m from every side, through armour. Gen 7 suits and later' },
  map: { n: 'MAP launcher', wt: 20, en: 24, price: 120000, d: 'a shell that bursts over the thickest group of enemies within 300 m: 220 to everything within 60 m, your own units too (30%). Twice a battle. Gen 8 suits and later' },
  sat: { n: 'Satellite cannon', wt: 24, en: 36, price: 160000, d: 'once a battle: the suit stands still for 6 s, then fires one beam 40 m wide and 1,000 m long, 1,500 to every enemy in it, 30% to your own. Gen 9 suits and later' },
};
export const WEAPON_TIER = [null, { dmg: 1, att: 0, price: 1 }, { dmg: 1.15, att: 0, price: 2.2 }, { dmg: 1.3, att: 1, price: 4 }, { dmg: 1.45, att: 1, price: 7 }, { dmg: 1.6, att: 2, price: 12 }] as const;
/** The highest Mk of weapon or part, and its name. Mk IV and Mk V only come in harder wars (`WAR.armTop`). */
export const TIER_MAX = 5;
export const mkName = (t: number) => `Mk ${['', 'I', 'II', 'III', 'IV', 'V'][Math.max(1, Math.min(TIER_MAX, t))]}`;
export const ABILITY_CD: Record<string, number> = { dash: 12, burst: 20, overwatch: 18, transform: 3, siege: 3 };

/* ---------- pilots ---------- */
export const RANK_NAMES = ['', 'Recruit', 'Regular', 'Veteran', 'Ace', 'Legend'];
/** How high a pilot's stat can go before Beyond the limit: an Ace 10, a Legend of yours 14 (enemy Legends 12). */
export const PILOT_CAP = { ace: 10, legend: 14, foeLegend: 12 };
export const RANK_XP = [0, 0, 100, 300, 700, 1500];
export const RANK_POINTS = [0, 0, 3, 3, 4, 5];
/** XP for each squad level. Levels past 5 open with the Veteran cadre upgrade between runs. */
export const SQUAD_RANK_XP = [100, 300, 700, 1200, 2000, 3000, 4200, 5600];
export const SQUAD_RANK_NAMES = ['Recruits', 'Regulars', 'Veterans', 'Hardened', 'Crack', 'Elite guard', 'Vanguard', 'Iron guard', 'Paragons'];
export const PROMOTE_XP = 700;
/** Commander levels: squad XP earned under this commander needed for level 1, 2 and 3. */
export const CMD_XP = [300, 800, 1600];
/** Road to Ace: a contract this many stars or more below the army's level gives only part of the progress. */
export const EASY_GAP = 2, EASY_SHARE = 0.5;
export const STAT_NAMES: Record<keyof Stats, string> = { re: 'Reaction', pi: 'Piloting', sh: 'Shooting', me: 'Melee', en: 'Endurance', co: 'Command' };
export const STAT_KEYS = ['re', 'pi', 'sh', 'me', 'en', 'co'] as (keyof Stats)[];
export const TRAITS: Record<string, string> = {
  Marksman: '+1 weak-point aim with ranged weapons',
  Duelist: '+1 melee attack score',
  Gunner: '+1 ranged attack score',
  Unkillable: '+2 on ejection and emergency landings',
  'Iron nerves': '+15 Focus',
  Hunter: '+1 attack score against enemy aces',
  Survivor: '+1 defence score below half HP',
};
export const METHOD_NAMES: Record<Method, string> = { melee: 'melee', rifle: 'rifle fire', sniper: 'sniping', artillery: 'heavy ordnance' };
export const TRIUMPH_STEP = ['', 'Enhanced', 'Tailor-made', 'Mastered'];

/* ---------- battle rules ---------- */
export const RULES = {
  flank: [1, 1.25, 1.5], minDmg: 0.1, cool: 4, coolWater: 8, boostHeat: 8,
  // dash-through (melee units run through the enemy instead of only standing and slashing)
  thirdLeave: 0.35, featPoint: 1, brink: 0.2, guardFeat: 1500, killFeats: [5, 10, 20, 35, 50, 75, 100], lockMax: 8, lockKeep: 0.4, lockFrame: 0.5, shieldHp: 160, guardW: 10, guardGap: 8, guardT: 8, guardCd: 10, guardReach: 180, pullOut: [2, 0, 0], pullSpeed: 1.4, passCd: 6, passOver: 16, passMax: 60, passT: 2.5, passSpeed: 1.6, passHero: 1.2, passDmg: 1.2, passBonus: 1, passDef: 1, passHeat: 6, passSlow: 1.2, passHits: 3, hotAt: 100, coolTo: 50,
  moraleSuit: 10, moraleAce: 0.5, moraleElite: 20, moraleShip: 10, moraleRegen: 1, rallyT: 15, rallyDist: 60, rallyTo: 40,
  dodgeCost: 0.5, focusFire: 1, focusIdle: 3, focusAura: 1, focusPenStep: 0.2, auraBase: 40, auraPer: 6, fearRange: 60,
  capR: 30, capT: 60, capTarget: 200, holdT: 300, limit: 1200, scrapT: 480, collectSq: 10, collectHero: 15, collectR: 14, collectXP: 5,
  takenXP: 25, dmgXP: 0.04, repairXP: 0.5, jamRange: 130, jamCd: 6, jamAtt: 2, jamSlow: 6, jamBlind: 6, jamWeapon: 4, jamXP: 8, flashR: 22, flashScatter: 14, chaseGiveUp: 20, chaseFocus: 0.2, retreatDef: 2, retreatAtt: 3, promptT: 3,
  ejectBase: 4, crashDef: 3, deploy: [90, 270] as [number, number],
};
export const KILL_XP = [0, 10, 20, 30, 60, 60]; // by enemy rank class
export const ASSIST = 0.3;

/* ---------- economy ---------- */
/**
 * Contract pay follows the enemy force. foePay: pay for each enemy squad in the contract, by that squad's rank (Recruit … Legend).
 * foeGen: extra share per suit generation above Gen 1. holdPay / storyPay: multipliers for those contract types.
 * avenge: chance that a killed enemy ace is avenged by someone close to them — [any ace, the best one you faced]. avengeGain: stat points the avenger has over the one you killed.
 * kinThird: share of those relatives who join neither army but the third force. thirdWeek: the week the third force first appears, with thirdStart aces (thirdMax at most).
 * thirdChance: chance by contract stars that it breaks into a battle; thirdAt: seconds into the fight when it arrives.
 * lifeKills: kill counts that get a line in the main character's story. fate: what each step of Mercy adds to, and each step of Blood takes from, their roll to live when shot down in the last story contract.
 * quick: Road to Ace progress of a main character with the Quick study talent.
 * The front is the share of the world the enemy holds (frontStart at the beginning). Every week it rises by frontDrift. A won contract pushes it back by frontWin for each star plus one;
 *   a lost or abandoned one lets it rise by frontLose for each star. Story contracts move it by frontStory [won, lost]. Salvage runs do not move it. 100 loses the war, 0 wins it.
 * Other hostile forces hold their own share (`fronts`: where it starts, how much it grows a week, the most it can reach, the week it begins). Your faction holds what is left; at nothing left the war is lost.
 *   thirdPush: what winning a contract against the third force pushes it back; thirdDown: what each of its aces you shoot down pushes it back; thirdPay: pay per ace in that contract.
 * recBlood / recMercy: points of Blood or Mercy on the war record that make one step (recMax steps at most). Each step of Blood adds recAvenge to the chance of an avenger
 *   and recKin (as a share) to the chance that a fallen pilot's relative steps forward; each step of Mercy adds recJoin to the share of them who ask to join you.
 *   Each third-force ace you shot down adds recThird (as a share, doubling at most) to the chance that it breaks into your battles.
 * capSell: what a captured suit sells for, as a share of its build price. capStudy: captured suits of one kind the lab needs to copy that generation.
 * shipPrize: what a captured enemy mothership sells for at full strength, by the contract's stars; it sells for that times the strength it has left, never less than shipFloor of it.
 * kin: chance per enemy suit destroyed in a battle that a dead pilot's relative or friend steps forward (at most kinMax a battle); kinJoin of them ask to fly for you,
 *   the rest train for kinWeeks weeks and come back as an enemy ace.
 * budget: share of the squads' own wages that the faction pays every week (the war budget). Commanders, aces, upkeep, repairs and new suits stay the player's.
 * recover: share of the suits a squad lost that come back, repaired, after a won battle (rounded down per squad).
 * Measured with AI-played armies (Dec 2026): 1★ ≈ 11–14k, 2★ ≈ 18–21k, 3★ ≈ 34k all campaign; 4★ and 5★ rise with the weeks as the enemy grows (≈ 75k to 195k).
 */
export const ECON = {
  /** A harder war pays more: contract pay and reward money × (1 + warPay × war level), and the war starts with warStart more funds a level. */ warPay: 0.2, warStart: 20000,
  start: 30000, foePay: [2000, 2800, 4500, 6000, 8000, 10000], foeGen: 0.1, holdPay: 1.15, storyPay: 1.25, recover: 0.5, budget: 1, avenge: [0.3, 0.7], avengeGain: 3, lifeKills: [10, 25, 50, 100, 200, 400], fate: 0.4, quick: 1.25, runLen: 10, lootFunds: [4000, 10000, 25000], restyle: 20000, genUp: [0, 0, 0, 0, 60000, 100000, 150000, 200000, 260000, 330000, 400000], recBlood: 10, recMercy: 5, recMax: 10, recAvenge: 0.03, recKin: 0.1, recJoin: 0.04, recThird: 0.25, kin: 0.003, kinMax: 0.15, kinJoin: 0.25, kinThird: 0.2, kinWeeks: 3, thirdWeek: 8, thirdStart: 2, thirdMax: 4, thirdChance: [0, 0, 0.2, 0.25, 0.3, 0.35], thirdAt: [25, 45], capSell: 0.5, capStudy: 5, shipPrize: [0, 4000, 6000, 8000, 10000, 12000], shipFloor: 0.25, bounty: [0, 200, 400, 800, 3000, 8000],
  squadWage: [300, 600, 900, 1200, 1200, 1200, 1200, 1200, 1200], heroWage: [0, 300, 600, 1200, 3000, 6000], eliteWage: 1500,
  killShare: [0, 0, 0.03, 0.06, 0.1, 0.2], upkeep: 1000, retreatFee: 0.2, shipRepair: 8000, hqCost: 15000, hqMax: 8,
  gen2: 25000, blueprint: 120000, gen3: 40000, gen3Weeks: 2, sell: 0.4, maxSquads: 20, maxProtos: 2,
  storyWeeks: [5, 10, 15], researchCost: [0, 0, 20000, 45000, 80000, 130000, 200000], researchWeeks: [0, 0, 2, 3, 3, 4, 4], genRefill: 0.25, debtFloor: -15000, wageFloor: -5000, debtSpares: 5, rivalHuntMul: 1.5, surviveXP: 20,
};
export const FACTIONS = [
  { n: 'Northern Accord', col: '#60a5fa', dark: '#1e3a8a', lead: 'Kai Morrow', leadCol: '#ffffff' },
  { n: 'Crimson League', col: '#f87171', dark: '#7f1d1d', lead: 'Vex Arden', leadCol: '#fde68a' },
];
