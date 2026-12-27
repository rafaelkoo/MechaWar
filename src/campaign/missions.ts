// The weekly mission board, and turning a mission into a battle.
import { mkName, BACKPACKS, GEAR_GEN, HERO_MELEE, HERO_WEAPONS, ECON, H, LINEAGE_KEYS, RNG, RULES, VAR_KEYS, W, WAR, EASY_GAP, shipSpecOf } from '../core/config';
import type { ArmyDef, Campaign, EnemySquadPlan, Hero, Loot, MType, Mission, SquadDef, Stance, VarKey } from '../core/types';
import type { BattleSetup } from '../sim/battle';
import { genTerrain, inBld } from '../sim/terrain';
import { warMul, wresLevel, genCeil, heroDef, heroReady, nid, recordEffects, roll, shipOf, sqMaxRank, sqStatCap } from './state';
import { typicalGains } from '../core/levels';
import { aceMods, leadFate, leadIntent, leadLend, talBag } from './life';
import { EVADE } from './meta';
import { missionSpot } from '../ui/screens';
import { leanOf, pickLine, storyOf } from '../story/deck';
import { villainJoins } from '../story/villain';
import { arbBoard, arbReason, stealthShip } from './arbiter';
import { SCRIPT } from '../story/script';
const ARB_SKIP = Object.entries(SCRIPT).filter(([k]) => k.startsWith('why.')).flatMap(([, l]) => l).filter(l => l.en.includes('{ours}')).map(l => l.id);
import { SQUAD_RANK_XP } from '../core/config';

const ADJ = ['Iron', 'Silent', 'Broken', 'Amber', 'Winter', 'Hollow', 'Red', 'Pale', 'Burning', 'Last', 'Granite', 'Midnight'];
const NOUN = ['Anvil', 'Harbour', 'Lantern', 'Ridge', 'Crossing', 'Orchard', 'Gate', 'Spire', 'Reach', 'Foundry', 'Causeway', 'Hollow'];
const AREAS = ['Kessel junkyard', 'the Varn wreck field', 'Old Harrow depot', 'the Salt Flats graveyard', 'Tannis breaker yard'];
export const TYPE_NAMES: Record<MType, string> = { assault: 'Assault', capture: 'Capture', hold: 'Hold the line', hunt: 'Rival hunt', scrap: 'Scrap collection', story: 'Story mission', skirmish: 'Skirmish', swarm: 'The Swarm' };
const TYPE_DESC: Record<MType, string> = {
  assault: 'Destroy the enemy mothership, or break every enemy unit.',
  capture: `Hold the three marked points. First side to ${RULES.capTarget} objective points wins.`,
  hold: `A larger force is coming. Keep your mothership alive for ${RULES.holdT / 60} minutes.`,
  hunt: 'A known enemy ace is in this force. Bring them down for a bigger bounty.',
  scrap: 'Collect salvage from the piles and bring it back to your ship. Low pay, low risk, and once in a long while a real find.',
  story: 'A decisive battle. Winning it moves the war forward.', skirmish: '', swarm: '',
};

/** The enemy force of a contract. A war level (`war`) adds squads and suit generations on top of what the stars and the week give. */
export function enemySquads(r: RNG, diff: number, week: number, mul = 1, war = 0): EnemySquadPlan[] {
  const n = Math.min(war ? 20 : 18, Math.round(([3, 5, 7, 9, 12, 15][diff] + (diff >= 4 ? Math.floor(week / 6) : 0)) * mul * (1 + WAR.count * war))), out: EnemySquadPlan[] = [];
  const bag: VarKey[] = ['A', 'A', 'A', 'A', 'M', 'M', 'M', 'H', 'H', 'S', 'S', 'B', 'T', 'T'];
  for (let i = 0; i < n; i++) out.push({ variant: i < 2 ? 'A' : r.pick(bag), rank: Math.max(0, Math.min(5, Math.round(diff / 2 - 1 + r.next() * 1.4 + (diff >= 4 ? week / 14 : 0)))) });
  const gen = Math.min(WAR.sqTop[war] ?? 3, 1 + (week >= 8 && diff >= 4 ? 1 : 0) + (week >= 14 && diff >= 4 ? 1 : 0) + WAR.sqGen[war]); // enemy squads pass Gen 3 only from war level 3 // in the ordinary war the enemy only escalates over the weeks from 4 stars up: 1 to 3 stars are the same fight all campaign
  for (const o of out) o.gen = gen;
  if (diff >= 2 && out.length) out[0].elite = true;
  if (war >= 2 && diff >= 3 && out.length > 4) out[1].elite = true;
  return out;
}
function scrapLoot(c: Campaign, r: RNG): Loot[] {
  const n = Math.round(14 * [1, 0.7, 0.5][Math.min(2, c.scrapStreak)]), out: Loot[] = [];
  const parts = ['w_saber_2', 'w_rifle_2', 'w_axe_2', 'w_snp_2', 'w_gat_2', 'head2', 'gen2', 'legs2', 'bp_thr', 'bp_shd', 'bp_mis', 'bp_rep'], rare = ['w_saber_3', 'w_rifle_3', 'w_snp_3', 'head3', 'gen3', 'legs3', ...(armTop(c) >= 4 ? partsOfMk(4) : [])]; // harder wars: Mk IV in the wrecks too
  let protos = c.protos;
  for (let i = 0; i < n; i++) {
    const x = r.next();
    if (x < 0.003) {
      const k = r.next();
      if (k < 0.15 && protos < ECON.maxProtos) { protos++; out.push({ k: 'proto', lineage: r.pick(LINEAGE_KEYS.filter(l => l !== 'general')) }); }
      else if (k < 0.5) out.push({ k: 'part', id: r.pick(rare) }); else out.push({ k: 'cash', v: Math.round(r.range(30000, 50000) / 500) * 500 });
    } else if (x < 0.018 + c.pity) out.push({ k: 'part', id: r.pick(parts) });
    else if (x < 0.098 + c.pity) out.push({ k: 'spare' });
    else out.push({ k: 'junk', v: Math.round(r.range(450, 850)) });
  }
  return out;
}
/** What a contract pays: an amount for every enemy squad in it, growing with that squad's rank and suit generation. So a harder contract pays more, and pay keeps up as the enemy escalates over the weeks. */
export const contractPay = (type: MType, foes: EnemySquadPlan[]) =>
  Math.round((foes.reduce((n, f) => n + ECON.foePay[f.rank] * (1 + ECON.foeGen * ((f.gen ?? 1) - 1)), 0) * (type === 'hold' ? ECON.holdPay : type === 'story' ? ECON.storyPay : 1)) / 100) * 100;
function mission(c: Campaign, r: RNG, type: MType, diff: number): Mission {
  const m: Mission = { id: nid(c, 'm'), seed: r.int(2 ** 31), type, diff, pay: 0, name: `Operation ${r.pick(ADJ)} ${r.pick(NOUN)}`, desc: TYPE_DESC[type], intel: r.int(3), squads: [], rivals: [] };
  if (type === 'scrap') {
    m.name = `Salvage run: ${AREAS[c.scrapArea % AREAS.length]}`; m.pay = 0; m.diff = 0; m.intel = 0; m.piles = scrapLoot(c, r); m.area = c.scrapArea;
    const e = r.next(); m.event = e < 0.6 ? 'none' : e < 0.85 ? 'scavengers' : e < 0.95 ? 'ambush' : 'turrets';
    return m;
  }
  const war = c.war ?? 0;
  m.squads = enemySquads(r, diff, c.week, type === 'hold' ? 1.3 : type === 'story' ? 1.2 : 1, war);
  m.pay = Math.round(contractPay(type, m.squads) * warMul(c));
  const ready = c.rivals.filter(h => heroReady(h) && !h.third), max = (type === 'story' ? 3 : diff >= 4 ? 2 : 1) + WAR.perMission[war], p = [0, 0.1, 0.25, 0.4, 0.55, 0.75][diff];
  for (const h of ready) if (m.rivals.length < max && (type === 'story' || r.chance(h.avenges ? Math.min(1, p * 2) : p))) m.rivals.push(h.id); // an avenger comes looking for you
  villainJoins(c, m, r); // the main villain turns up more often
  // The third force breaks into other people's battles: one ace, two on the big contracts. It is announced, so the player can plan for it.
  const tf = c.rivals.filter(h => h.third && heroReady(h));
  if (tf.length && type !== 'hunt' && r.chance(Math.min(1, (ECON.thirdChance[diff] ?? 0) * (type === 'story' ? 2 : 1) * recordEffects(c).third))) { const n = Math.min(tf.length, diff >= 4 ? 2 : 1), pool = [...tf]; m.third = []; for (let i = 0; i < n; i++) m.third.push(pool.splice(r.int(pool.length), 1)[0].id); }
  return m;
}
/** Builds this week's board. Everything about each mission is fixed here from its seed, so reloading changes nothing. */
/** The difficulty the mission board is built around: it follows the win record. */
export const armyLevel = (c: Campaign) => Math.min(4, 1 + Math.floor(c.rep / 2));
/** True when a contract is far enough below the army's level that it only gives part of the Road to Ace progress. Story missions and rival hunts always count in full. */
export const tooEasy = (c: Campaign, m: Mission) => m.type !== 'story' && m.type !== 'hunt' && m.diff <= armyLevel(c) - EASY_GAP;
/** What a contract's reward is worth: it follows the stars. 1 and 2 stars common, 3 rare, 4 and 5 legendary. */
/** The stars a contract shows: its own, plus the war level. */
export const stars = (c: Campaign, m: Mission) => (m.diff ? m.diff + (c.war ?? 0) : 0);
export const lootTier = (m: Mission) => (m.diff <= 2 ? 0 : m.diff === 3 ? 1 : 2);
/**
 * Every contract but a salvage run and the final battle shows a reward before it is taken: funds, a rare part, or a talent for the main character.
 * It is fixed from the contract's own seed. While the main character lives there is always at least one talent on the board.
 */
/** Why each contract on the board is being fought, from the story script; the line counts as used once the contract is taken. */
export function setReasons(c: Campaign) {
  const s = storyOf(c), onBoard = c.board.map(m => m.reasonId).filter((x): x is string => !!x);
  for (const m of c.board) {
    if (m.reasonId || (m.final && !m.three)) continue;
    const sec = m.third?.length ? 'why.third' : m.type === 'story' ? 'why.assault' : `why.${m.type}`;
    const foe = m.hunt ? c.rivals.find(h => h.id === m.hunt)?.pilot.name : undefined;
    const p = arbReason(c, m, missionSpot(c.seed, m.seed).sector) ?? pickLine(c, sec, { premise: s.premise, lean: leanOf(c), ship: 'ok', villain: 'none' }, { sector: missionSpot(c.seed, m.seed).sector, enemy: foe }, new RNG(m.seed ^ 0x5707), { mark: false, avoid: c.arb ? [...onBoard, ...ARB_SKIP] : onBoard }); // the Arbiters have no high command: lines about our own side's army do not fit them
    if (p) { m.reason = p.text; m.reasonId = p.id; onBoard.push(p.id); }
  }
}
function setLoot(c: Campaign) {
  const alive = !!c.lead && !c.lead.fell && !c.lead.end, fresh = c.board.filter(m => m.type !== 'scrap' && !m.final && !m.loot);
  for (const m of fresh) { const x = new RNG(m.seed ^ 0x10075).next(); m.loot = { k: alive && (m.type === 'story' || x < 0.4) ? 'talent' : x < 0.7 ? 'part' : 'funds', tier: lootTier(m) }; }
  if (alive && fresh.length && !c.board.some(m => m.loot?.k === 'talent')) fresh[c.week % fresh.length].loot!.k = 'talent';
}
export function genBoard(c: Campaign) {
  roll(c, r => {
    if (c.arb) { arbBoard(c, r, mission); const f = c.board.find(x => x.final); if (f) villainJoins(c, f, r); }
    else if (c.final) { // the run's contracts are done: nothing is left but the battle that decides the war
      const m = mission(c, r, 'story', 5); m.story = ECON.storyWeeks.length; m.final = true; m.intel = 2; m.third = undefined; villainJoins(c, m, r);
      m.name = 'The Last Line'; m.desc = 'Every contract was leading here. Win and the war is won. Lose and the war is lost.';
      c.board = [m];
    } else {
    const base = armyLevel(c), types: MType[] = ['assault', 'assault', 'capture', 'hold'];
    const keep = c.board.filter(m => m.type === 'story');
    c.board = [mission(c, r, 'scrap', 0)];
    for (let d = 1; d <= Math.min(5, base + 1); d++) c.board.push(mission(c, r, r.pick(types), d)); // every step up to one above the army's level, so there is always a next rung
    const known = c.rivals.filter(h => heroReady(h) && h.scouted && !h.third);
    if (known.length && r.chance(0.45)) { const t = r.pick(known), m = mission(c, r, 'hunt', Math.max(2, base)); m.hunt = t.id; m.rivals = [t.id]; m.intel = 2; m.name = `Hunt: ${t.pilot.name}`; c.board.push(m); }
    const next = c.storyDone + 1;
    if (keep.length) c.board.push(...keep);
    else if (next < ECON.storyWeeks.length && c.week >= ECON.storyWeeks[next - 1]) { const m = mission(c, r, 'story', 2 + next); m.story = next; m.intel = 2; m.name = ['The Breakthrough', 'The Long Ridge'][next - 1]; c.board.push(m); } // the last great battle is the final one, and comes when the front says so
    }
    if (c.week >= 6 && !c.bpOffer) { const free = LINEAGE_KEYS.filter(l => l !== 'general' && !c.blueprints.includes(l)); if (free.length) c.bpOffer = r.pick(free); }
    const stock = ['w_sct_2', 'w_mlr_2', 'w_rifle_2', 'w_saber_2', 'w_axe_2', 'w_snp_2', 'w_mg_2', 'w_gat_2', 'w_bazooka_2', 'w_art_2', 'head2', 'gen2', 'legs2', 'bp_thr', 'bp_mis', 'bp_shd', 'bp_rep', 'spare'];
    const war = warOf(c), at = armTop(c), top = [...LOOT_PARTS[1], ...(at >= 4 && (c.week >= 6 || war >= 3) ? partsOfMk(4) : []), ...(at >= 5 && c.week >= 6 ? partsOfMk(5) : [])]; // harder wars: Mk III from week 1, Mk IV and Mk V later
    // Basic kit is always for sale: the four backpacks and spare parts. Mk II parts come and go; Mk III turn up now and then from week 6 (from week 1 in a harder war).
    const ceil = genCeil(c), basics = ['bp_thr', 'bp_mis', 'bp_shd', 'bp_rep', 'spare', ...(c.week >= 10 || ceil >= 4 ? ['bp_drn'] : []), ...(ceil >= 4 ? ['bp_fng', 'bp_grd', 'bp_wir', 'w_claw_2', 'w_lnc_2'] : []), ...(ceil >= 5 ? ['bp_bit', 'bp_tal', 'bp_bom', 'w_claw_3', 'w_lbc_2'] : []), ...(ceil >= 6 ? ['bp_vol', 'bp_fin', 'w_lbc_3', 'w_lnc_3', 'w_whp_2'] : []), ...(ceil >= 7 ? ['bp_swd', 'w_whp_3', 'w_rlg_2'] : []), ...(ceil >= 8 ? ['bp_map', 'w_rlg_3', 'w_twn_2'] : []), ...(ceil >= 9 ? ['bp_sat', 'w_twn_3'] : [])], seen = new Set<string>(basics); // the drone rack is late kit: on sale from week 10, and it needs a better generator
    for (const w of [...new Set([...HERO_WEAPONS, ...HERO_MELEE])]) { const lv = wresLevel(c, w); if (lv && (GEAR_GEN[w] ?? 1) <= ceil) for (let t = 2; t <= lv; t++) { basics.push(`w_${w}_${t}`); seen.add(`w_${w}_${t}`); } } // what the shop's workshop has researched
    c.shop = basics.map(id => ({ id, price: 0 }));
    while (c.shop.length < basics.length + 5) { const id = (c.week >= 6 || war >= 1) && r.chance(0.2 + 0.05 * war) ? r.pick(top) : r.pick(stock); if (!seen.has(id)) { seen.add(id); c.shop.push({ id, price: 0 }); } }
  });
  setLoot(c); setReasons(c);
}
/** The parts a contract can give as its reward, by tier. */
export const LOOT_PARTS = [['w_sct_2', 'w_mlr_2', 'w_rifle_2', 'w_saber_2', 'w_axe_2', 'w_snp_2', 'w_mg_2', 'w_gat_2', 'w_bazooka_2', 'w_art_2', 'head2', 'gen2', 'legs2'], ['w_sct_3', 'w_mlr_3', 'w_rifle_3', 'w_saber_3', 'w_axe_3', 'w_snp_3', 'w_gat_3', 'head3', 'gen3', 'legs3']];
/** Parts of one Mk: the main weapons and the three suit parts. */
export const partsOfMk = (t: number) => t <= 2 ? LOOT_PARTS[0] : t === 3 ? LOOT_PARTS[1] : ['mlr', 'rifle', 'sct', 'saber', 'axe', 'snp', 'gat'].map(w => `w_${w}_${t}`).concat([`head${t}`, `gen${t}`, `legs${t}`]);
const warOf = (c: Campaign) => Math.min(WAR.max, c.war ?? 0);
/** The best Mk this war can give: Mk III, Mk IV from war level 2, Mk V from war level 4. */
export const armTop = (c: Campaign) => WAR.armTop[warOf(c)];
/**
 * The Mk of each part a contract gives, by its reward tier. A harder war moves every reward up one grade from level 1, and one more from level 4 (the top tier there: Mk V + Mk IV).
 * Grades: Mk II; Mk III; two Mk III; Mk IV + Mk III; two Mk IV; Mk V + Mk IV. Never above what the war can give.
 */
export function lootMks(c: Campaign, tier: number): number[] {
  const w = warOf(c), g = w >= 4 && tier >= 2 ? 5 : Math.min(5, tier + (w >= 1 ? 1 : 0) + (w >= 4 ? 1 : 0)), top = armTop(c);
  const plan = [[2], [3], [3, 3], [4, 3], [4, 4], [5, 4]][g];
  return plan.map(t => Math.min(top, t)).concat(g === 3 && top < 4 ? [3] : []);
}
/** From war level 3, a top-tier contract also gives one piece of gear made for your newest suit's generation (Gen 4 and later). */
export function lootGear(c: Campaign, tier: number): number { const g = Math.max(0, ...c.heroes.map(h => h.suit.gen)); return tier >= 2 && warOf(c) >= 3 && g >= 4 ? g : 0; }
/** Pick that gear: the newest-generation gear the suit can carry, preferring what you do not own yet. */
export function gearFor(c: Campaign, gen: number, r: RNG): string {
  const all = Object.entries(GEAR_GEN).filter(([, g]) => g >= 4 && g <= gen).sort((a, b) => b[1] - a[1]);
  const id = (k: string) => (BACKPACKS[k] ? `bp_${k}` : `w_${k}_${Math.min(3, armTop(c))}`), own = (k: string) => (c.inv[id(k)] ?? 0) > 0 || c.heroes.some(h => h.suit.parts.bp === k);
  const top = all.filter(([k]) => !own(k)), pool = (top.length ? top : all); if (!pool.length) return '';
  const best = pool[0][1]; return id(r.pick(pool.filter(([, g]) => g >= best - 1).map(([k]) => k)));
}
/** The part reward in words. */
export function lootPartText(c: Campaign, tier: number): string {
  const mk = lootMks(c, tier).map(t => mkName(t)), n = mk.length;
  const head = n === 1 ? `A ${mk[0]} part` : mk.every(x => x === mk[0]) ? `${['', '', 'Two', 'Three'][n]} ${mk[0]} parts` : `A ${mk[0]} part and a ${mk[1]} part`;
  const g = lootGear(c, tier); return g ? `${head}. Plus gear made for Gen ${g} suits.` : head;
}

export interface Selection { squads: string[]; heroes: string[] }
const sqDef = (p: EnemySquadPlan, i: number, r: RNG, tag = 'e'): SquadDef => ({ ref: `${tag}${i}`, name: p.variant, variant: p.variant, suits: 5, rank: p.rank, gen: p.gen ?? 1, xp: p.rank ? SQUAD_RANK_XP[p.rank - 1] : 0, gains: typicalGains(p.variant, p.rank), elite: p.elite ? { name: 'Commander', co: 4 + r.int(3) } : null, ai: true, aggr: 1 });
/** How an enemy ace fights to the end: one with a grudge or a dead relative to avenge goes for the cockpit, and would rather blow up than surrender; the third force too. */
const foeMind = (h: Hero) => ({ intent: (h.pilot.scars?.some(q => q.k === 'grudge') || h.avenges || h.third ? 'kill' : 'any') as 'kill' | 'any', fanatic: !!(h.avenges || h.third) });
/** The final battle. The war record weighs on the main character's fate there. */
export const lastStory = (m: Mission) => !!m.final;
/** A paragraph for a story contract, chosen by where the war record leans. */
export function storyNote(c: Campaign, m: Mission): string {
  if (!m.story) return '';
  return STORY[Math.min(STORY.length, m.story) - 1][recordEffects(c).lean];
}
const STORY: Record<'blood' | 'mercy' | 'even', string>[] = [
  { blood: 'Word of what your army leaves behind has gone ahead of you. The enemy holds this line with pilots who have already lost someone to you, and they will not give ground.',
    mercy: 'The enemy knows your army takes prisoners. Some of the pilots on this line would rather be taken than die for it, if you give them the chance.',
    even: 'Nobody on the other side has made up their mind about you yet. Break this line and they will.' },
  { blood: 'Every ridge you took was paid for in pilots, theirs more than yours. The families of the dead are in the cockpits now, and the third force names your army in its broadcasts.',
    mercy: 'Pilots you sent home alive have talked. The enemy command has moved its hardest units here because it no longer trusts the rest to fight you.',
    even: 'The war has settled into a count of ridges. This one decides which army spends the winter on the high ground.' },
  { blood: 'This is the last line, and nobody on it expects to be spared. Your own pilots know what that kind of fight costs the ones who lead it.',
    mercy: 'This is the last line. Half the army facing you is looking for a reason to stop, and what you have done so far is the only reason they have.',
    even: 'This is the last line. Whatever kind of army you are, this is where it gets decided.' },
];
export function buildSetup(c: Campaign, m: Mission, sel: Selection): BattleSetup {
  const r = new RNG(m.seed), terrain = genTerrain(m.seed, m.type === 'scrap');
  const mine: ArmyDef = { ship: true, shipSpec: c.arb ? stealthShip(c.ship ?? {}) : shipOf(c), squads: c.squads.filter(s => sel.squads.includes(s.id) && s.suits > 0).map(s => ({ ref: s.id, name: s.name, variant: s.variant, suits: s.suits, rank: s.rank, maxRank: sqMaxRank(c), statCap: sqStatCap(c), elite: s.elite, ai: s.ai, aggr: s.aggr, gen: c.gens[s.variant], xp: s.xp, gains: s.gains, grow: s.grow })),
    heroes: c.heroes.filter(h => sel.heroes.includes(h.id) && heroReady(h)).slice(0, c.hq).map((h, _i, all) => { const d = { ...heroDef(h), over: c.meta?.cap ?? 0 }, mine = h.id === c.lead?.id, md = aceMods(c, h, all.map(q => q.id)), intent = mine ? leadIntent(c) : 'any', lend = !mine && c.lead?.id && !c.lead.fell && all.some(q => q.id === c.lead!.id) ? leadLend(c) : 0, tal = talBag(c, h); md.att += lend; if (!mine && !md.att && !md.def && !tal) return d; return { ...d, intent, ...(tal ? { tal } : {}), spec: { ...d.spec, attMod: d.spec.attMod + md.att, defMod: d.spec.defMod + md.def }, ...(mine ? { fate: lastStory(m) ? leadFate(c) : 0, evade: EVADE[c.meta?.evade ?? 0], defuse: c.lead?.path === 'disable' } : {}) }; }) }; // Headquarters sets how many aces can fly in one mission
  const plan = c.easy ? m.squads.slice(0, Math.max(2, Math.ceil(m.squads.length * 0.75))) : m.squads; // easier setting: a quarter fewer enemy squads
  const fl = Math.max(1, Math.min(3, 1 + Math.floor(m.diff / 3))); // the enemy's mothership: better parts on harder contracts, a main cannon from 4 stars
  const foe: ArmyDef = { ship: m.type !== 'scrap', shipSpec: shipSpecOf({ hull: fl, guns: fl, beam: m.diff >= 4 ? fl - 1 : 0, engine: 1, hangar: 1 }), squads: plan.map((p, i) => sqDef(p, i, r)), heroes: m.rivals.map(id => c.rivals.find(h => h.id === id)).filter((h): h is Hero => !!h && heroReady(h)).map(h => ({ ...heroDef(h), flee: !!h.third, ...foeMind(h) })) };
  const s: BattleSetup = { star: c.lead && !c.lead.fell && !c.lead.end ? c.lead.id || c.lead.squad : undefined, seed: m.seed, terrain, type: m.type, armies: [mine, foe], fx: true, cmdAI: [false, true], smart: [true, true],
    stance: [m.type === 'scrap' ? 'objective' : c.order && c.order !== 'mission' ? c.order : m.type === 'capture' ? 'objective' : m.type === 'hold' ? 'hold' : 'advance', 'advance'] };
  if (m.three?.obj.k === 'pacify') for (const h of mine.heroes) if (!(h.ref === c.lead?.id && c.lead.path === 'kill')) h.intent = 'disable'; // the job is to disarm, so everyone aims for arms, legs and cameras
  if (m.three) { s.third = { ship: true, shipSpec: shipSpecOf({ hull: fl, guns: fl, beam: m.diff >= 4 ? fl - 1 : 0, engine: 1, hangar: 1 }), squads: m.three.squads.map((p, i) => sqDef(p, i, r, 'f')), heroes: [] }; s.obj = m.three.obj; s.coalition = m.three.coalition; }
  if (m.type === 'capture' && !m.three) s.cps = [[W / 2, H / 2], [W / 2, 120], [W / 2, H - 120]];
  if (m.type === 'scrap') {
    s.piles = []; s.events = [];
    for (const loot of m.piles ?? []) { let x = 0, y = 0, n = 0; do { x = r.range(300, W - 110); y = r.range(50, H - 50); } while ((inBld(terrain, x, y, 14) || s.piles.some(p => Math.hypot(p.x - x, p.y - y) < 40)) && n++ < 40); s.piles.push({ x, y, loot }); }
    const gang = (n: number, rank: number, elite: boolean) => ({ ship: false, heroes: [], squads: Array.from({ length: n }, (_, i) => sqDef({ variant: i ? r.pick(VAR_KEYS.filter(v => v !== 'B' && v !== 'T')) : 'A', rank: rank + r.int(2), elite: elite && i === 0 }, i, r, 'x')) });
    if (m.event === 'scavengers') s.events.push({ t: r.range(60, 120), army: gang(3, 0, false), msg: 'Scavengers have turned up to fight over the scrap!' });
    if (m.event === 'ambush') s.events.push({ t: r.range(70, 130), army: gang(5 + Math.floor(c.week / 5), 1, true), msg: 'Ambush! An enemy patrol is moving in.' });
    if (m.event === 'turrets') { const cx = r.range(480, W - 200), cy = r.range(150, H - 150); foe.turrets = [[cx - 30, cy - 30], [cx + 30, cy - 30], [cx - 30, cy + 30], [cx + 30, cy + 30]]; }
  }
  const tf = (m.third ?? []).map(id => c.rivals.find(h => h.id === id)).filter((h): h is Hero => !!h && heroReady(h));
  if (tf.length) (s.events ??= []).push({ t: r.range(ECON.thirdAt[0], ECON.thirdAt[1]), side: 2, edge: r.chance(0.5) ? 'top' : 'bottom', army: { ship: false, squads: [], heroes: tf.map(h => ({ ...heroDef(h), ...foeMind(h) })) }, msg: 'A third force has broken into the battle. It is attacking both sides' });
  return s;
}
