// Campaign state: creating a campaign, pilots, suits, inventory, saving.
import { mkName, TIER_MAX, WRES, SUIT_TRAITS, TRAIT_KEYS, traitCount, PILOT_CAP, SQ_GEN_MAX, BP_REMOTE, GEAR_GEN, BACKPACKS, ECON, FACTIONS, GEN, GEN_MAX, LINEAGES, LINEAGE_KEYS, PARTS, RANK_XP, RNG, WAR, WEAPONS, WEAPON_TIER, RULES, STAT_KEYS, SHIP_KEYS, SHIP_PARTS, SHIP_RULES, shipSpecOf, type ShipKey } from '../core/config';
import { SQUAD_STAT_CAP, newGrow, typicalGains } from '../core/levels';
import type { Campaign, Hero, HeroDef, HeroSpec, Lineage, Method, Pilot, Profile, Side, Squad, Stats, Suit, VarKey, WSpec } from '../core/types';

export const FIRST = ['Kai', 'Vex', 'Sable', 'Dray', 'Mira', 'Oren', 'Tessa', 'Juno', 'Rook', 'Lena', 'Marek', 'Ines', 'Cato', 'Yuki', 'Bram', 'Nadia', 'Silas', 'Rhea', 'Tobin', 'Asha', 'Garrick', 'Elio', 'Wren', 'Hale', 'Petra', 'Ivo', 'Soren', 'Lyra', 'Dax', 'Maren'];
export const LAST = ['Morrow', 'Arden', 'Quinn', 'Holt', 'Vance', 'Kessler', 'Okoro', 'Lindqvist', 'Tanaka', 'Reyes', 'Brandt', 'Cho', 'Falk', 'Novak', 'Sato', 'Ward', 'Ibarra', 'Stroud', 'Halloran', 'Kimura', 'Voss', 'Almeida', 'Draper', 'Nakai', 'Rourke'];
export const SQUAD_NAMES = ['Anvil', 'Bastion', 'Cobalt', 'Dagger', 'Ember', 'Falcon', 'Granite', 'Hornet', 'Iron', 'Javelin', 'Kestrel', 'Lancer', 'Mauler', 'Nomad', 'Onyx', 'Pike', 'Quarry', 'Raptor', 'Sabre', 'Talon', 'Umber', 'Viper', 'Warden', 'Zephyr'];

/** Runs fn with the campaign's random stream and stores the stream position back, so saves stay deterministic. */
export function roll<T>(c: Campaign, fn: (r: RNG) => T): T { const r = new RNG(c.rng); const v = fn(r); c.rng = r.s; return v; }
export const nid = (c: Campaign, p: string) => `${p}${++c.nid}`;
export const pilotName = (r: RNG) => `${r.pick(FIRST)} ${r.pick(LAST)}`;
const profile = (): Profile => ({ dmg: { melee: 0, rifle: 0, sniper: 0, artillery: 0 }, flank: 0, total: 0, dodged: 0, shotAt: 0, taken: 0, weak: 0, hits: 0, battles: 0, lowHp: 0, heroKills: 0 });
/** A new pilot's kind of human: at random, up to the main character's type, now and then one above it. */
export function rollHuman(c: Campaign, id: string): number {
  const L = Math.max(0, Math.min(5, c.lead?.type ?? 0)); let h = 2166136261; for (const ch of id + c.seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const r = (h >>> 0) / 4294967296, r2 = ((h >>> 8) & 0xffff) / 65536;
  return L < 5 && r < 0.2 ? L + 1 : Math.floor(r2 * (L + 1));
}
export function newPilot(c: Campaign, name: string, rank: number, stats: Stats): Pilot {
  const id = nid(c, 'p');
  return { human: rollHuman(c, id), hl: 1, id, name, rank, path: rank >= 4 ? 'ace' : null, xp: RANK_XP[rank], killXP: 0, survXP: 0, stats: { ...stats }, points: 0, traits: [], profile: profile(), scars: [], triumphs: {}, triumphCount: 0, injured: 0, kills: 0, earned: 0, grow: newGrow() };
}
export const DEFAULT_WEAPONS: Record<Lineage, [string, string]> = { general: ['rifle', 'saber'], blade: ['saber', 'mg'], marksman: ['snp', 'saber'], raider: ['rifle', 'saber'], fortress: ['gat', 'bazooka'], multilock: ['mlr', 'saber'] };
export function newSuit(lineage: Lineage, gen: number, owner: string, col: string): Suit {
  const [w1, w2] = DEFAULT_WEAPONS[lineage];
  return { lineage, gen, parts: { head: 1, gen: 1, legs: 1, bp: '', w1, w1t: 1, w2, w2t: 1 }, hpPct: 1, repair: 0, tunedFor: owner, col, pending: null };
}
export function newHero(c: Campaign, name: string, rank: number, stats: Stats, lineage: Lineage, col: string, rival: boolean): Hero {
  const pilot = newPilot(c, name, rank, stats);
  return { id: nid(c, 'h'), pilot, suit: newSuit(lineage, 1, pilot.id, col), set: { ai: rival, aggr: 1, pursuit: rival ? 'judge' : 'ask', held: false }, rival, status: 'active', scouted: false, last: '', history: [] };
}
export function newSquad(c: Campaign, variant: VarKey, r: RNG): Squad {
  const used = new Set(c.squads.map(s => s.name)), free = SQUAD_NAMES.filter(n => !used.has(n));
  return { id: nid(c, 's'), name: free.length ? r.pick(free) : `Squad ${c.nid}`, variant, suits: 5, xp: 0, rank: 0, starXP: 0, starKill: 0, elite: null, kills: 0, ai: true, aggr: 1, gains: [], grow: newGrow() };
}
export const FACTION_COLS = ['#e0f2fe', '#bbf7d0', '#fef08a', '#fbcfe8', '#ddd6fe', '#fed7aa', '#99f6e4', '#f5f5f4'];
export const RIVAL_COLS = ['#fb7185', '#c084fc', '#fbbf24', '#34d399', '#f472b6', '#a3e635', '#fdba74', '#67e8f9'];
const RIVAL_SEEDS: { lineage: Lineage; stats: Stats }[] = [
  { lineage: 'blade', stats: { re: 9, pi: 8, sh: 5, me: 9, en: 8, co: 3 } },
  { lineage: 'marksman', stats: { re: 8, pi: 7, sh: 9, me: 4, en: 7, co: 3 } },
  { lineage: 'fortress', stats: { re: 6, pi: 5, sh: 9, me: 5, en: 9, co: 5 } },
];

/**
 * A new campaign. Everyone starts level: seven recruit squads, no aces on either side. Aces — yours and the enemy's — rise from squads that fight well.
 * `withAces` is for the quick battle and the tests only: it adds a ready-made lead ace, a commander squad and three enemy aces.
 */
/** `meta` are the upgrades bought between runs: more funds, newer suits and a longer run take effect here, the rest where they are used. */
/** How much more a contract pays at this war level. */
export const warMul = (c: Campaign) => 1 + ECON.warPay * Math.min(WAR.max, c.war ?? 0);
export function newCampaign(name: string, faction: Side, seed: number, withAces = false, meta: Record<string, number> = {}, war = 0): Campaign {
  const c: Campaign = {
    v: 1, seed, rng: seed, name: name.slice(0, 30) || 'Commander', faction, week: 1, funds: ECON.start + ECON.warStart * Math.min(WAR.max, war), hq: 2, squads: [], heroes: [], rivals: [], inv: { spare: 2 }, shop: [], board: [],
    blueprints: [], bpOffer: null, pending: [], log: [], memorial: [], scrapStreak: 0, scrapArea: 0, pity: 0, protos: 0, storyDone: 0, nid: 0, won: false, rep: 0, gens: { A: 1, M: 1, H: 1, S: 1, B: 1, T: 1 }, research: null, easy: false, run: { done: 0, len: ECON.runLen + 2 * (meta.len ?? 0), won: 0 }, meta: { ...meta }, record: { blood: 0, mercy: 0, met: 0, hunted: 0 }, captured: {}, study: {}, war: Math.max(0, Math.min(WAR.max, Math.floor(war) || 0)),
  };
  c.funds += 10000 * (meta.funds ?? 0);
  c.ship = startShip(meta);
  if (meta.gen) for (const k of Object.keys(c.gens) as VarKey[]) c.gens[k] = Math.min(sqTop(c), 1 + meta.gen);
  roll(c, r => {
    for (const v of ['A', 'A', 'M', 'H', 'S', 'T', 'A'] as VarKey[]) c.squads.push(newSquad(c, v, r));
    if (withAces) {
          c.squads[6].elite = { name: pilotName(r), co: 5 }; c.squads[6].rank = 1; c.squads[6].xp = 100; c.squads[6].gains = typicalGains('A', 1);
      c.heroes.push(newHero(c, FACTIONS[faction].lead, 4, { re: 8, pi: 7, sh: 8, me: 6, en: 7, co: 4 }, 'general', FACTIONS[faction].leadCol, false));
      const other = FACTIONS[1 - faction];
      RIVAL_SEEDS.forEach((s, i) => c.rivals.push(newHero(c, i === 0 ? other.lead : pilotName(r), 4, s.stats, s.lineage, RIVAL_COLS[i], true)));
    } else for (let i = 0; i < WAR.aces[c.war ?? 0]; i++) { // a war level: the enemy already has aces when the war begins
      const lin = r.pick(LINEAGE_KEYS), f = LINEAGES[lin]; let name = pilotName(r); for (let n = 0; n < 8 && c.rivals.some(q => q.pilot.name === name); n++) name = pilotName(r);
      const h = newHero(c, name, 4, { re: 5 + r.int(3), pi: Math.max(f.req, 5 + r.int(3)), sh: lin === 'blade' ? 4 : 6 + r.int(3), me: lin === 'blade' ? 8 : 4 + r.int(3), en: 5 + r.int(4), co: 3 }, lin, RIVAL_COLS[i % RIVAL_COLS.length], true);
      warKit(c, h, r); h.history.push('Week 1: already an ace when the war began'); c.rivals.push(h);
    }
  });
  return c;
}

/* ---------- suits ---------- */
/** A Gen 8+ suit's traits, drawn the first time they are needed (the same draw every time for this pilot and generation). */
export function suitTraits(p: Pilot, s: Suit, r?: RNG): string[] {
  const n = traitCount(s.gen); if (!n) return [];
  if (!r && (s.traits?.length ?? 0) === n) return s.traits!;
  let h = 7; for (const ch of p.id + ':' + s.gen) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const rng = r ?? new RNG(h), pool = [...TRAIT_KEYS], keep = r ? [] : (s.traits ?? []).filter(k => SUIT_TRAITS[k]).slice(0, n);
  const out = [...keep]; for (const k of keep) pool.splice(pool.indexOf(k), 1);
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rng.next() * pool.length), 1)[0]);
  s.traits = out; return out;
}
export function suitSpec(p: Pilot, s: Suit): HeroSpec {
  const f = LINEAGES[s.lineage], g = GEN[s.gen]!, head = PARTS.head[s.parts.head]!, gen = PARTS.gen[s.parts.gen]!, legs = PARTS.legs[s.parts.legs]!, bp = s.parts.bp;
  let arm = f.arm + gen.arm + (s.lineage === 'fortress' ? g.arm : f.light ? 0 : Math.floor(g.arm / 2));
  let mob = f.mob + legs.mob + (f.light ? g.mob : s.lineage === 'fortress' ? 0 : Math.ceil(g.mob / 2));
  let walk = f.walk * legs.spd, boost = f.boost * legs.spd, req = f.req + g.req + legs.req;
  const weapons: WSpec[] = [{ id: s.parts.w1, tier: s.parts.w1t }];
  if (s.parts.w2) weapons.push({ id: s.parts.w2, tier: s.parts.w2t });
  weapons.push({ id: s.parts.wm || 'knife', tier: s.parts.wmt ?? 1 }); const hands = weapons.length; // the melee slot: a knife unless something better is fitted
  let weight = head.wt + gen.wt + legs.wt, energy = head.en + legs.en, value: number = g.value + head.price + gen.price + legs.price;
  for (const w of weapons) { const d = WEAPONS[w.id]; weight += d.wt; energy += d.en; value += d.price * WEAPON_TIER[w.tier]!.price; }
  if (bp) { const b = BACKPACKS[bp]; weight += b.wt; energy += b.en; value += b.price; if (bp === 'thr') { boost *= 1.2; mob += 1; req += 1; } if (bp === 'mis') weapons.push({ id: 'missile', tier: 1 }); const remote = BP_REMOTE[bp]; if (remote) weapons.push({ id: remote, tier: 1 }); }
  const tr = suitTraits(p, s), has = (k: string) => tr.includes(k);
  if (has('layered')) arm += 3; if (has('light')) mob += 2; if (has('vernier')) boost *= 1.2;
  const deficit = Math.max(0, req - Math.floor(p.stats.pi)), tuned = s.tunedFor && s.tunedFor !== p.id ? -2 : 0;
  mob -= deficit; walk *= 1 - 0.07 * deficit; boost *= 1 - 0.07 * deficit;
  const wl = f.wl + g.wl;
  return { hp: Math.round(f.hp * g.hp), arm, tier: f.tier, mob, walk, boost, sight: Math.round((f.sight + head.sight) * (has('sensors') ? 1.3 : 1)), weapons, hands, traits: tr.length ? tr : undefined, attMod: head.acc + tuned, defMod: tuned, shield: bp === 'shd' || bp === 'grd', shieldAll: bp === 'grd', fin: bp === 'fin', wide: bp === 'map' || bp === 'sat' ? bp : undefined, limiter: s.gen >= 6, sgen: s.gen, selfRepair: bp === 'rep' ? 2 : 0,
    ability: f.ability, abLvl: f.ability && s.gen >= 2 ? Math.min(2, s.gen - 1) : 0, lockB: s.lineage === 'multilock' ? 1 + s.gen : 0, value, weight, wl, energy, budget: gen.budget, req, deficit, ok: weight <= wl && energy <= gen.budget };
}
/**
 * A war level re-arms an enemy ace: a later generation, better parts, higher stats, and from Gen 4 the gear of that generation.
 * Does nothing in the ordinary war. A suit is never given more than it can carry and power.
 */
export function warKit(c: Campaign, h: Hero, r: RNG) {
  const L = Math.min(WAR.max, c.war ?? 0); if (!L) return;
  const s = h.suit, P = s.parts, gen = Math.max(s.gen, h.third ? WAR.thirdGen[L] : WAR.aceGen[L]), t = h.third ? 3 : WAR.aceParts[L];
  s.gen = gen; P.head = Math.max(P.head, t); P.gen = Math.max(P.gen, t); P.legs = Math.max(P.legs, t); P.w1t = Math.max(P.w1t, t); if (P.w2) P.w2t = Math.max(P.w2t, t);
  const cap = (h.pilot.rank >= 5 ? 12 : 10) + L; for (const k of STAT_KEYS) h.pilot.stats[k] = Math.min(cap, h.pilot.stats[k] + WAR.aceStat[L]);
  if (gen >= 4) {
    const melee = s.lineage === 'blade' || s.lineage === 'raider';
    if (melee) { if (P.w1 === 'saber') P.w1 = 'claw'; else if (P.w2 === 'saber') P.w2 = 'claw'; if (r.next() < 0.35 && !WEAPONS[P.w1]?.two && !WEAPONS[P.w2]?.two) { P.wm = r.next() < 0.5 ? 'gsw' : 'lnc'; P.wmt = t; } } // some carry a great sword or a lance on the back
    const far = s.lineage === 'marksman'; // a sniper stays back: remote blades that reach 55 m are no use to it
    P.bp = r.pick(melee ? (gen >= 5 ? ['tal', 'fng'] : ['fng']) : s.lineage === 'fortress' ? ['grd'] : gen >= 5 ? (far ? ['bit', 'grd'] : ['bit', 'grd', 'fng']) : far ? ['grd'] : ['fng', 'grd']);
    for (const fix of [() => { P.legs = Math.min(P.legs, 2); }, () => { P.head = Math.min(P.head, 2); }, () => { P.legs = 1; }, () => { P.head = 1; }, () => { P.bp = ''; }]) { if (suitSpec(h.pilot, s).ok) break; fix(); }
  }
  h.pilot.stats.pi = Math.max(h.pilot.stats.pi, Math.min(cap, suitSpec(h.pilot, s).req));
}
/** The war record, read as steps: what the way you have fought does to the campaign from here on. */
export function recordEffects(c: Campaign) {
  const r = c.record ?? { blood: 0, mercy: 0, met: 0, hunted: 0 };
  const blood = Math.min(ECON.recMax, Math.floor(r.blood / ECON.recBlood)), mercy = Math.min(ECON.recMax, Math.floor(r.mercy / ECON.recMercy));
  return { blood, mercy, lean: blood > mercy ? 'blood' as const : mercy > blood ? 'mercy' as const : 'even' as const,
    avenge: blood * ECON.recAvenge, kin: 1 + blood * ECON.recKin, join: mercy * ECON.recJoin, third: Math.min(2, 1 + r.hunted * ECON.recThird) };
}
export function heroDef(h: Hero): HeroDef {
  const p = h.pilot, sc = (k: string) => p.scars.filter(s => s.k === k);
  return { ref: h.id, name: p.name, rank: p.rank, stats: p.stats, spec: suitSpec(p, h.suit), traits: p.traits, adapted: sc('adapted').map(s => s.method as Method), grudge: sc('grudge').map(s => s.vs!), fear: sc('fear').map(s => s.vs!),
    tri: p.triumphs, ai: h.set.ai, aggr: h.set.aggr, pursuit: h.set.pursuit, rival: h.rival, held: h.set.held, col: h.suit.col, aura: p.path === 'elite', hpPct: h.suit.hpPct, xp: p.xp, grow: p.grow, look: `${h.suit.lineage}-g${h.suit.gen}`, human: p.human, hl: p.hl };
}
/** How many targets this pilot's lock-on weapons work on at once in this suit: half the pilot's Reaction rounded up, plus the Multi-lock frame's own bonus. 0 when no lock-on weapon is fitted. */
export function suitLocks(p: Pilot, s: Suit): number {
  const sp = suitSpec(p, s); if (!sp.weapons.some(w => WEAPONS[w.id].lock)) return 0;
  return Math.min(RULES.lockMax, Math.floor((Math.floor(p.stats.re) + 1) / 2) + sp.lockB);
}
export const heroReady = (h: Hero) => h.status === 'active' && h.pilot.injured === 0 && h.suit.repair === 0;

/* ---------- inventory ---------- */
export function itemName(id: string): string {
  if (id === 'spare') return 'Spare suit parts (refills one squad suit)';
  if (id.startsWith('proto_')) return `Prototype frame — ${LINEAGES[id.slice(6) as Lineage].n} Gen 2`;
  if (id.startsWith('bp_')) return BACKPACKS[id.slice(3)].n;
  if (id.startsWith('w_')) { const [, w, t] = id.split('_'); return `${WEAPONS[w].n} ${mkName(+t)}`; }
  if (id.startsWith('wp_')) return `${WEAPONS[id.slice(3)].n} parts`;
  const m = /^(head|gen|legs)(\d)$/.exec(id);
  if (m) return `${{ head: 'Sensor head', gen: 'Generator', legs: 'Thruster legs' }[m[1] as 'head']} ${mkName(+m[2])}`;
  return id;
}
export function itemPrice(id: string): number {
  if (id === 'spare') return 800;
  if (id.startsWith('proto_')) return 30000;
  if (id.startsWith('bp_')) return BACKPACKS[id.slice(3)].price;
  if (id.startsWith('w_')) { const [, w, t] = id.split('_'); return Math.round(Math.max(WEAPONS[w].price, 2000) * WEAPON_TIER[+t]!.price); } // a knife Mk II is still worth something
  if (id.startsWith('wp_')) return WRES.pay / ECON.sell;
  const m = /^(head|gen|legs)(\d)$/.exec(id);
  return m ? PARTS[m[1] as 'head'][+m[2]]!.price : 0;
}
export const give = (c: Campaign, id: string, n = 1) => { c.inv[id] = (c.inv[id] || 0) + n; if (c.inv[id] <= 0) delete c.inv[id]; };
export const has = (c: Campaign, id: string) => (c.inv[id] || 0) > 0;
/** How far the shop has researched a weapon: 0, or the best Mk it sells every week (2 or 3). */
export const wresLevel = (c: Campaign, w: string) => { const n = c.wres?.[w] ?? 0; return n >= WRES.mk3 ? 3 : n >= WRES.mk2 ? 2 : 0; };

/* ---------- saving ---------- */
const KEY = 'mechawar.save.1';
export function save(c: Campaign) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* storage unavailable: play on without saving */ } }
export function load(): Campaign | null { try { const s = localStorage.getItem(KEY); return s ? parse(s) : null; } catch { return null; } }
export function wipe() { try { localStorage.removeItem(KEY); } catch { /* nothing to remove */ } }
export function parse(s: string): Campaign | null {
  try {
    const c = JSON.parse(s) as Campaign; if (!c || c.v !== 1 || !Array.isArray(c.squads) || !Array.isArray(c.heroes)) return null;
    c.gens ??= { A: 1, M: 1, H: 1, S: 1, B: 1, T: 1 }; c.research ??= null; c.easy ??= false; c.rep ??= 0; c.captured ??= {}; c.study ??= {}; c.record ??= { blood: 0, mercy: 0, met: 0, hunted: 0 }; c.run ??= { done: 0, len: ECON.runLen, won: 0 }; c.meta ??= {}; c.war ??= 0; c.ship ??= startShip(c.meta); if (typeof c.final !== 'boolean') delete c.final; if (c.lead) c.lead.talents ??= c.lead.talent ? { [c.lead.talent]: 1 } : {}; // saves from older builds
    for (const q of c.squads) { q.gains ??= typicalGains(q.variant, q.rank); q.grow ??= newGrow(); }
    for (const h of [...c.heroes, ...c.rivals]) h.pilot.grow ??= newGrow();
    return c;
  } catch { return null; }
}

/** The mothership a campaign starts with: every part Mk 1, one Mk higher for each level of the Shipyard upgrade bought between runs. */
export function startShip(meta: Record<string, number> = {}): Record<ShipKey, number> { const lv = 1 + (meta.yard ?? 0), o = {} as Record<ShipKey, number>; for (const k of SHIP_KEYS) o[k] = Math.min(3, lv); return o; }
/** The whole mothership's parts as a spec for battle. */
export const shipOf = (c: Campaign) => shipSpecOf(c.ship ?? startShip(c.meta));
/** Mothership upkeep a week: the standard amount, more for every Mk above the first. */
export const shipUpkeep = (c: Campaign) => ECON.upkeep + SHIP_RULES.upkeep * SHIP_KEYS.reduce((n, k) => n + Math.max(0, (c.ship?.[k] ?? 1) - 1), 0);
/** What a sunk mothership costs to repair: a base sum and a share of what its parts are worth. */
export const shipRepair = (c: Campaign) => Math.round((SHIP_RULES.repairBase + SHIP_RULES.repairShare * SHIP_KEYS.reduce((n, k) => { let v = 0; for (let m = 2; m <= (c.ship?.[k] ?? 1); m++) v += SHIP_PARTS[k][m]!.price; return n + v; }, 0)) / 500) * 500;
/** How high one of your pilots' stats can go: 10, or 14 for a Legend, plus what was bought between runs. */
/** The highest generation squads can be researched to in this run (Gen 3, more with the Mass-production line). */
export const sqTop = (c: Campaign) => Math.min(SQ_GEN_MAX, 3 + (c.meta?.sqgen ?? 0));
/** The highest level a squad can reach, and the limit on each squad stat (more with the Veteran cadre). */
export const sqMaxRank = (c: Campaign) => 5 + (c.meta?.sqlv ?? 0);
export const sqStatCap = (c: Campaign) => SQUAD_STAT_CAP + (c.meta?.sqlv ?? 0);
export const statCap = (p: Pilot, c?: Campaign) => (p.rank >= 5 ? PILOT_CAP.legend : PILOT_CAP.ace) + (c?.meta?.cap ?? 0);

/** The newest generation a custom suit can be in this campaign: Gen 3, or further when the Machine generation upgrade was bought between runs. */
export const genCeil = (c: Campaign) => Math.max(3, Math.min(GEN_MAX, 1 + (c.meta?.forge ?? 0)));
/** The generation a piece of gear needs, 0 when any suit can carry it. `v` is a backpack id, or a weapon as `id:tier`. */
export const gearGen = (v: string) => GEAR_GEN[v.split(':')[0]] ?? 0;
