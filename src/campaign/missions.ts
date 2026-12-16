// The weekly mission board, and turning a mission into a battle.
import { ECON, FINAL, GEN, H, LINEAGE_KEYS, RNG, RULES, VAR_KEYS, W } from '../core/config';
import type { ArmyDef, Campaign, EnemySquadPlan, Hero, HeroDef, Lineage, Loot, MType, Mission, SquadDef, Stance, VarKey } from '../core/types';
import type { BattleSetup } from '../sim/battle';
import { genTerrain, inBld } from '../sim/terrain';
import { heroDef, heroReady, newHero, nid, pilotName, roll } from './state';

const ADJ = ['Iron', 'Silent', 'Broken', 'Amber', 'Winter', 'Hollow', 'Red', 'Pale', 'Burning', 'Last', 'Granite', 'Midnight'];
const NOUN = ['Anvil', 'Harbour', 'Lantern', 'Ridge', 'Crossing', 'Orchard', 'Gate', 'Spire', 'Reach', 'Foundry', 'Causeway', 'Hollow'];
const AREAS = ['Kessel junkyard', 'the Varn wreck field', 'Old Harrow depot', 'the Salt Flats graveyard', 'Tannis breaker yard'];
export const TYPE_NAMES: Record<MType, string> = { assault: 'Assault', capture: 'Capture', hold: 'Hold the line', hunt: 'Rival hunt', scrap: 'Scrap collection', story: 'Story mission', skirmish: 'Skirmish' };
const TYPE_DESC: Record<MType, string> = {
  assault: 'Destroy the enemy mothership, or break every enemy unit.',
  capture: `Hold the three marked points. First side to ${RULES.capTarget} objective points wins.`,
  hold: `A larger force is coming. Keep your mothership alive for ${RULES.holdT / 60} minutes.`,
  hunt: 'A known enemy ace is in this force. Bring them down for a bigger bounty.',
  scrap: 'Collect salvage from the piles and bring it back to your ship. Low pay, low risk, and once in a long while a real find.',
  story: 'A decisive battle. Winning it moves the war forward.', skirmish: '',
};

function enemySquads(r: RNG, diff: number, week: number, mul = 1): EnemySquadPlan[] {
  const n = Math.min(18, Math.round(([3, 5, 7, 9, 12, 15][diff] + (diff >= 3 ? Math.floor(week / 6) : 0)) * mul)), out: EnemySquadPlan[] = [];
  const bag: VarKey[] = ['A', 'A', 'A', 'A', 'M', 'M', 'M', 'H', 'H', 'S', 'S', 'B', 'T', 'T'];
  for (let i = 0; i < n; i++) out.push({ variant: i < 2 ? 'A' : r.pick(bag), rank: Math.max(0, Math.min(5, Math.round(diff / 2 - 1 + r.next() * 1.4 + (diff >= 3 ? week / 14 : 0)))) });
  if (diff >= 2 && out.length) out[0].elite = true;
  return out;
}
function scrapLoot(c: Campaign, r: RNG): Loot[] {
  const n = Math.round(14 * [1, 0.7, 0.5][Math.min(2, c.scrapStreak)]), out: Loot[] = [];
  const parts = ['w_saber_2', 'w_rifle_2', 'w_axe_2', 'w_snp_2', 'w_gat_2', 'head2', 'gen2', 'legs2', 'bp_thr', 'bp_shd', 'bp_mis', 'bp_rep'], rare = ['w_saber_3', 'w_rifle_3', 'w_snp_3', 'head3', 'gen3', 'legs3'];
  let protos = c.protos;
  for (let i = 0; i < n; i++) {
    const x = r.next();
    if (x < 0.003) {
      const k = r.next();
      if (k < 0.15 && protos < ECON.maxProtos) { protos++; out.push({ k: 'proto', lineage: r.pick(LINEAGE_KEYS.filter(l => l !== 'general')) }); }
      else if (k < 0.5) out.push({ k: 'part', id: r.pick(rare) }); else out.push({ k: 'cash', v: Math.round(r.range(30000, 50000) / 500) * 500 });
    } else if (x < 0.018 + c.pity) out.push({ k: 'part', id: r.pick(parts) });
    else if (x < 0.098 + c.pity) out.push({ k: 'spare' });
    else out.push({ k: 'junk', v: Math.round(r.range(100, 220)) });
  }
  return out;
}
function mission(c: Campaign, r: RNG, type: MType, diff: number): Mission {
  const m: Mission = { id: nid(c, 'm'), seed: r.int(2 ** 31), type, diff, pay: type === 'story' && diff >= 5 ? FINAL.pay : Math.round(ECON.pay[diff] * (type === 'hold' ? 1.15 : type === 'story' ? 1.5 : 1)), name: `Operation ${r.pick(ADJ)} ${r.pick(NOUN)}`, desc: TYPE_DESC[type], intel: r.int(3), squads: [], rivals: [] };
  if (type === 'scrap') {
    m.name = `Salvage run: ${AREAS[c.scrapArea % AREAS.length]}`; m.pay = 0; m.diff = 0; m.intel = 0; m.piles = scrapLoot(c, r); m.area = c.scrapArea;
    const e = r.next(); m.event = e < 0.6 ? 'none' : e < 0.85 ? 'scavengers' : e < 0.95 ? 'ambush' : 'turrets';
    return m;
  }
  m.squads = enemySquads(r, diff, c.week, type === 'hold' ? 1.3 : type === 'story' ? 1.2 : 1);
  const ready = c.rivals.filter(h => heroReady(h)), max = type === 'story' ? 3 : diff >= 4 ? 2 : 1, p = [0, 0.1, 0.25, 0.4, 0.55, 0.75][diff];
  for (const h of ready) if (m.rivals.length < max && (type === 'story' || r.chance(p))) m.rivals.push(h.id);
  return m;
}
/** Builds this week's board. Everything about each mission is fixed here from its seed, so reloading changes nothing. */
export function genBoard(c: Campaign) {
  roll(c, r => {
    const base = Math.min(4, 1 + Math.floor(c.rep / 2)), types: MType[] = ['assault', 'assault', 'capture', 'hold'];
    const keep = c.board.filter(m => m.type === 'story');
    c.board = [mission(c, r, 'scrap', 0)];
    for (const d of [...new Set([1, Math.max(1, base - 1), base, Math.min(5, base + 1)])]) c.board.push(mission(c, r, r.pick(types), d));
    const known = c.rivals.filter(h => heroReady(h) && h.scouted);
    if (known.length && r.chance(0.45)) { const t = r.pick(known), m = mission(c, r, 'hunt', Math.max(2, base)); m.hunt = t.id; m.rivals = [t.id]; m.intel = 2; m.name = `Hunt: ${t.pilot.name}`; c.board.push(m); }
    const next = c.storyDone + 1;
    if (keep.length) c.board.push(...keep);
    else if (next <= ECON.storyWeeks.length && c.week >= ECON.storyWeeks[next - 1]) { const m = mission(c, r, 'story', 2 + next); m.story = next; m.intel = 2; m.name = ['The Breakthrough', 'The Long Ridge', 'The Last Line'][next - 1]; c.board.push(m); }
    if (c.week >= 6 && !c.bpOffer) { const free = LINEAGE_KEYS.filter(l => l !== 'general' && !c.blueprints.includes(l)); if (free.length) c.bpOffer = r.pick(free); }
    const stock = ['w_rifle_2', 'w_saber_2', 'w_axe_2', 'w_snp_2', 'w_mg_2', 'w_gat_2', 'w_bazooka_2', 'w_art_2', 'head2', 'gen2', 'legs2', 'bp_thr', 'bp_mis', 'bp_shd', 'bp_rep', 'spare'];
    const top = ['w_rifle_3', 'w_saber_3', 'w_axe_3', 'w_snp_3', 'w_gat_3', 'head3', 'gen3', 'legs3'];
    c.shop = []; const seen = new Set<string>();
    while (c.shop.length < 6) { const id = c.week >= 6 && r.chance(0.2) ? r.pick(top) : r.pick(stock); if (!seen.has(id)) { seen.add(id); c.shop.push({ id, price: 0 }); } }
  });
}

export interface Selection { squads: string[]; heroes: string[] }
const sqDef = (p: EnemySquadPlan, i: number, r: RNG, tag = 'e'): SquadDef => ({ ref: `${tag}${i}`, name: p.variant, variant: p.variant, suits: 5, rank: p.rank, elite: p.elite ? { name: 'Commander', co: 4 + r.int(3) } : null, ai: true, aggr: 1 });

function buildFinal(c: Campaign, m: Mission, sel: Selection, r: RNG, terrain: ReturnType<typeof genTerrain>): BattleSetup {
  const mine: ArmyDef = { ship: true, squads: c.squads.filter(s => sel.squads.includes(s.id) && s.suits > 0).map(s => ({ ref: s.id, name: s.name, variant: s.variant, suits: s.suits, rank: s.rank, elite: s.elite, ai: s.ai, aggr: s.aggr })),
    heroes: c.heroes.filter(h => sel.heroes.includes(h.id) && heroReady(h)).map(heroDef) };
  const bag: VarKey[] = ['A', 'A', 'M', 'M', 'H', 'H', 'S', 'B', 'T'];
  const mkSq = (n: number, rank: number, elites: number, tag: string): SquadDef[] =>
    Array.from({ length: n }, (_, i) => sqDef({ variant: i < 2 ? 'A' : r.pick(bag), rank, elite: i < elites }, i, r, tag));

  const foe: ArmyDef = { ship: true, superweapon: true, turrets: FINAL.turrets, squads: mkSq(7, 2, 1, 'f1_'),
    heroes: c.rivals.slice(1).filter(heroReady).slice(0, 1).map(heroDef) };

  // Phase 2: Tri-Star Gen 2 Ace Trio
  const triLins: Lineage[] = ['blade', 'marksman', 'raider'];
  const triHeroes: HeroDef[] = triLins.map((lin, i) => {
    const h = newHero(c, `${pilotName(r)} (Tri-Star)`, 4, { re: 7, pi: 8, sh: 7, me: 7, en: 7, co: 4 }, lin, '#fb923c', true);
    h.id = `tristar_${m.seed}_${i}`;
    h.suit.gen = 2; h.suit.parts = { head: 2, gen: 2, legs: 2, bp: 'thr', w1: h.suit.parts.w1, w1t: 2, w2: h.suit.parts.w2, w2t: 2 };
    return { ...heroDef(h), pack: 'tristar' };
  });

  // Phase 3: Apsalus III Mobile Armor Boss
  const maDef: HeroDef = {
    ref: 'boss_ma', name: FINAL.ma.name, rank: 5,
    stats: { re: 5, pi: 5, sh: 8, me: 4, en: 9, co: 5 },
    spec: { hp: FINAL.ma.hp, arm: FINAL.ma.arm, tier: FINAL.ma.tier, mob: FINAL.ma.mob, walk: FINAL.ma.walk, boost: FINAL.ma.boost, sight: FINAL.ma.sight,
      weapons: [], attMod: 2, defMod: 0, shield: false, selfRepair: 0, ability: null, abLvl: 0, value: 80000, weight: 0, wl: 999, energy: 0, budget: 999, req: 0, deficit: 0, ok: true },
    traits: ['Iron nerves'], adapted: [], grudge: [], fear: [], tri: { artillery: 2 },
    ai: true, aggr: 2, pursuit: 'never', rival: true, held: false, col: '#f87171', aura: false, look: 'fortress-g3', hpPct: 1, boss: 'ma',
  };

  // Phase 4: Guaranteed Enemy Leader in Gen 3 Flagship (revived/augmented if previously killed)
  const baseLead = c.rivals[0];
  const leadCopy: Hero = structuredClone(baseLead);
  leadCopy.status = 'active'; leadCopy.pilot.injured = 0; leadCopy.pilot.rank = 5;
  leadCopy.suit.gen = 3; leadCopy.suit.hpPct = 1; leadCopy.suit.repair = 0;
  leadCopy.suit.parts = { ...leadCopy.suit.parts, head: 3, gen: 3, legs: 3, bp: 'shd', w1t: 3, w2t: 3 };
  if (baseLead.status === 'dead') {
    leadCopy.pilot.stats.re = Math.min(12, leadCopy.pilot.stats.re + 1);
    leadCopy.pilot.stats.pi = Math.min(12, leadCopy.pilot.stats.pi + 1);
    leadCopy.pilot.scars.push({ k: 'augmented' });
  }
  const leadDef: HeroDef = { ...heroDef(leadCopy), boss: 'leader' };

  return {
    seed: m.seed, terrain, type: m.type, armies: [mine, foe], fx: true, cmdAI: [false, true], stance: ['advance', 'advance'],
    events: [
      { t: FINAL.triStarAt, army: { ship: false, squads: [], heroes: triHeroes }, msg: 'Alert: The enemy Tri-Star ace squad has launched!' },
      { t: FINAL.maAt, army: { ship: false, squads: mkSq(1, 2, 0, 'f3_'), heroes: [maDef] }, msg: `WARNING: ${FINAL.ma.name} Mobile Armor detected!` },
      { t: FINAL.leaderAt, army: { ship: false, squads: mkSq(1, 3, 1, 'f4_'), heroes: [leadDef] }, msg: `${leadDef.name} has sortied in a Gen 3 flagship!` },
    ],
  };
}

export function buildSetup(c: Campaign, m: Mission, sel: Selection): BattleSetup {
  const r = new RNG(m.seed), terrain = genTerrain(m.seed, m.type === 'scrap');
  if (m.story === 3) return buildFinal(c, m, sel, r, terrain);
  const mine: ArmyDef = { ship: true, squads: c.squads.filter(s => sel.squads.includes(s.id) && s.suits > 0).map(s => ({ ref: s.id, name: s.name, variant: s.variant, suits: s.suits, rank: s.rank, elite: s.elite, ai: s.ai, aggr: s.aggr })),
    heroes: c.heroes.filter(h => sel.heroes.includes(h.id) && heroReady(h)).map(heroDef) };
  const foe: ArmyDef = { ship: m.type !== 'scrap', squads: m.squads.map((p, i) => sqDef(p, i, r)), heroes: m.rivals.map(id => c.rivals.find(h => h.id === id)).filter((h): h is Hero => !!h && heroReady(h)).map(heroDef) };
  const s: BattleSetup = { seed: m.seed, terrain, type: m.type, armies: [mine, foe], fx: true, cmdAI: [false, true],
    stance: [({ hold: 'hold', capture: 'objective', scrap: 'objective' } as Partial<Record<MType, Stance>>)[m.type] ?? 'advance', 'advance'] };
  if (m.type === 'capture') s.cps = [[W / 2, H / 2], [W / 2, 120], [W / 2, H - 120]];
  if (m.type === 'scrap') {
    s.piles = []; s.events = [];
    for (const loot of m.piles ?? []) { let x = 0, y = 0, n = 0; do { x = r.range(300, W - 110); y = r.range(50, H - 50); } while (inBld(terrain, x, y, 12) && n++ < 20); s.piles.push({ x, y, loot }); }
    const gang = (n: number, rank: number, elite: boolean) => ({ ship: false, heroes: [], squads: Array.from({ length: n }, (_, i) => sqDef({ variant: i ? r.pick(VAR_KEYS.filter(v => v !== 'B' && v !== 'T')) : 'A', rank: rank + r.int(2), elite: elite && i === 0 }, i, r, 'x')) });
    if (m.event === 'scavengers') s.events.push({ t: r.range(60, 120), army: gang(3, 0, false), msg: 'Scavengers have turned up to fight over the scrap!' });
    if (m.event === 'ambush') s.events.push({ t: r.range(70, 130), army: gang(5 + Math.floor(c.week / 5), 1, true), msg: 'Ambush! An enemy patrol is moving in.' });
    if (m.event === 'turrets') { const cx = r.range(480, W - 200), cy = r.range(150, H - 150); foe.turrets = [[cx - 30, cy - 30], [cx + 30, cy - 30], [cx - 30, cy + 30], [cx + 30, cy + 30]]; }
  }
  return s;
}
