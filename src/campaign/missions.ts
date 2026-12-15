// The weekly mission board, and turning a mission into a battle.
import { ECON, H, LINEAGE_KEYS, RNG, RULES, VAR_KEYS, W , EASY_GAP } from '../core/config';
import type { ArmyDef, Campaign, EnemySquadPlan, Hero, Loot, MType, Mission, SquadDef, Stance, VarKey } from '../core/types';
import type { BattleSetup } from '../sim/battle';
import { genTerrain, inBld } from '../sim/terrain';
import { heroDef, heroReady, nid, recordEffects, roll } from './state';
import { typicalGains } from '../core/levels';
import { aceMods, leadFate } from './life';
import { SQUAD_RANK_XP } from '../core/config';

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
  const n = Math.min(18, Math.round(([3, 5, 7, 9, 12, 15][diff] + (diff >= 4 ? Math.floor(week / 6) : 0)) * mul)), out: EnemySquadPlan[] = [];
  const bag: VarKey[] = ['A', 'A', 'A', 'A', 'M', 'M', 'M', 'H', 'H', 'S', 'S', 'B', 'T', 'T'];
  for (let i = 0; i < n; i++) out.push({ variant: i < 2 ? 'A' : r.pick(bag), rank: Math.max(0, Math.min(5, Math.round(diff / 2 - 1 + r.next() * 1.4 + (diff >= 4 ? week / 14 : 0)))) });
  const gen = 1 + (week >= 8 && diff >= 4 ? 1 : 0) + (week >= 14 && diff >= 4 ? 1 : 0); // the enemy only escalates over the weeks from 4 stars up: 1 to 3 stars are the same fight all campaign
  for (const o of out) o.gen = gen;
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
  m.squads = enemySquads(r, diff, c.week, type === 'hold' ? 1.3 : type === 'story' ? 1.2 : 1);
  m.pay = contractPay(type, m.squads);
  const ready = c.rivals.filter(h => heroReady(h) && !h.third), max = type === 'story' ? 3 : diff >= 4 ? 2 : 1, p = [0, 0.1, 0.25, 0.4, 0.55, 0.75][diff];
  for (const h of ready) if (m.rivals.length < max && (type === 'story' || r.chance(h.avenges ? Math.min(1, p * 2) : p))) m.rivals.push(h.id); // an avenger comes looking for you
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
export const lootTier = (m: Mission) => (m.diff <= 2 ? 0 : m.diff === 3 ? 1 : 2);
/**
 * Every contract but a salvage run and the final battle shows a reward before it is taken: funds, a rare part, or a talent for the main character.
 * It is fixed from the contract's own seed. While the main character lives there is always at least one talent on the board.
 */
function setLoot(c: Campaign) {
  const alive = !!c.lead && !c.lead.fell && !c.lead.end, fresh = c.board.filter(m => m.type !== 'scrap' && !m.final && !m.loot);
  for (const m of fresh) { const x = new RNG(m.seed ^ 0x10075).next(); m.loot = { k: alive && (m.type === 'story' || x < 0.4) ? 'talent' : x < 0.7 ? 'part' : 'funds', tier: lootTier(m) }; }
  if (alive && fresh.length && !c.board.some(m => m.loot?.k === 'talent')) fresh[c.week % fresh.length].loot!.k = 'talent';
}
export function genBoard(c: Campaign) {
  roll(c, r => {
    if (c.final) { // the front is at one end: nothing is left but the battle that decides the war
      const m = mission(c, r, 'story', 5); m.story = ECON.storyWeeks.length; m.final = c.final; m.intel = 2; m.third = undefined;
      m.name = c.final === 'attack' ? 'The Last Line' : 'The Last Stand';
      m.desc = c.final === 'attack' ? 'The enemy army has nothing left but this base. Win here and the war is won. Lose and they take ground back.' : 'Hostile forces hold almost everything. Hold here and they are thrown back. Lose and the war is lost.';
      c.board = [m];
    } else {
    const base = armyLevel(c), types: MType[] = ['assault', 'assault', 'capture', 'hold'];
    const keep = c.board.filter(m => m.type === 'story');
    c.board = [mission(c, r, 'scrap', 0)];
    for (let d = 1; d <= Math.min(5, base + 1); d++) c.board.push(mission(c, r, r.pick(types), d)); // every step up to one above the army's level, so there is always a next rung
    // The third force can be met head on once it holds ground: its aces alone, no squads, no ship. Driving them off pushes it back.
    // One ace against a young army, two once the army can take 3-star contracts.
    const tfs = c.rivals.filter(h => h.third && heroReady(h));
    if (frontOf(c, 'third') >= 3 && tfs.length && r.chance(0.5)) { const two = base >= 3, m = mission(c, r, 'hunt', two ? 5 : 4); m.foe = 'third'; m.squads = []; m.third = undefined; m.rivals = tfs.slice(0, two ? 2 : 1).map(h => h.id); m.pay = ECON.thirdPay * m.rivals.length; m.intel = 2; m.name = 'Drive off the third force'; m.desc = 'Shoot down or drive off every third-force ace. They leave when badly hurt. Each of them can take an army of recruits apart.'; c.board.push(m); }
    const known = c.rivals.filter(h => heroReady(h) && h.scouted && !h.third);
    if (known.length && r.chance(0.45)) { const t = r.pick(known), m = mission(c, r, 'hunt', Math.max(2, base)); m.hunt = t.id; m.rivals = [t.id]; m.intel = 2; m.name = `Hunt: ${t.pilot.name}`; c.board.push(m); }
    const next = c.storyDone + 1;
    if (keep.length) c.board.push(...keep);
    else if (next < ECON.storyWeeks.length && c.week >= ECON.storyWeeks[next - 1]) { const m = mission(c, r, 'story', 2 + next); m.story = next; m.intel = 2; m.name = ['The Breakthrough', 'The Long Ridge'][next - 1]; c.board.push(m); } // the last great battle is the final one, and comes when the front says so
    }
    if (c.week >= 6 && !c.bpOffer) { const free = LINEAGE_KEYS.filter(l => l !== 'general' && !c.blueprints.includes(l)); if (free.length) c.bpOffer = r.pick(free); }
    const stock = ['w_mlr_2', 'w_rifle_2', 'w_saber_2', 'w_axe_2', 'w_snp_2', 'w_mg_2', 'w_gat_2', 'w_bazooka_2', 'w_art_2', 'head2', 'gen2', 'legs2', 'bp_thr', 'bp_mis', 'bp_shd', 'bp_rep', 'spare'];
    const top = ['w_mlr_3', 'w_rifle_3', 'w_saber_3', 'w_axe_3', 'w_snp_3', 'w_gat_3', 'head3', 'gen3', 'legs3'];
    // Basic kit is always for sale: the four backpacks and spare parts. Mk II parts come and go; Mk III turn up now and then from week 6.
    const basics = ['bp_thr', 'bp_mis', 'bp_shd', 'bp_rep', 'spare', ...(c.week >= 10 ? ['bp_drn'] : [])], seen = new Set<string>(basics); // the drone rack is late kit: on sale from week 10, and it needs a better generator
    c.shop = basics.map(id => ({ id, price: 0 }));
    while (c.shop.length < basics.length + 5) { const id = c.week >= 6 && r.chance(0.2) ? r.pick(top) : r.pick(stock); if (!seen.has(id)) { seen.add(id); c.shop.push({ id, price: 0 }); } }
  });
  setLoot(c);
}
/** The parts a contract can give as its reward, by tier. */
export const LOOT_PARTS = [['w_mlr_2', 'w_rifle_2', 'w_saber_2', 'w_axe_2', 'w_snp_2', 'w_mg_2', 'w_gat_2', 'w_bazooka_2', 'w_art_2', 'head2', 'gen2', 'legs2'], ['w_mlr_3', 'w_rifle_3', 'w_saber_3', 'w_axe_3', 'w_snp_3', 'w_gat_3', 'head3', 'gen3', 'legs3']];

export interface Selection { squads: string[]; heroes: string[] }
const sqDef = (p: EnemySquadPlan, i: number, r: RNG, tag = 'e'): SquadDef => ({ ref: `${tag}${i}`, name: p.variant, variant: p.variant, suits: 5, rank: p.rank, gen: p.gen ?? 1, xp: p.rank ? SQUAD_RANK_XP[p.rank - 1] : 0, gains: typicalGains(p.variant, p.rank), elite: p.elite ? { name: 'Commander', co: 4 + r.int(3) } : null, ai: true, aggr: 1 });
/** How far a contract moves the front: down if won, up if lost (in points of the enemy's share of the world). */
/** The hostile forces, the enemy army first. Each holds its own share of the world. */
export const FRONT_KEYS = ['army', 'third'];
export const FRONT_NAMES: Record<string, string> = { army: 'Enemy army', third: 'Third force' };
export const frontOf = (c: Campaign, k: string) => (k === 'army' ? c.front ?? ECON.frontStart : c.fronts?.[k] ?? 0);
export const hostile = (c: Campaign) => FRONT_KEYS.reduce((n, k) => n + frontOf(c, k), 0);
/** Is this force on the move yet? The third force only once it exists. */
export const frontActive = (c: Campaign, k: string) => k === 'army' || (c.week >= ECON.fronts[k].from && (k !== 'third' || c.rivals.some(h => h.third)));
export const frontDrift = (c: Campaign, k: string) => (!frontActive(c, k) ? 0 : k === 'army' ? ECON.frontDrift : ECON.fronts[k].drift);
/** Move one force's share, inside its own limits and never past what is left of the world. Returns how far it really moved. */
export function frontMove(c: Campaign, k: string, d: number): number {
  const was = frontOf(c, k), rest = hostile(c) - was, v = Math.max(0, Math.min(was + d, k === 'army' ? 100 : ECON.fronts[k].max, 100 - rest));
  if (k === 'army') c.front = v; else (c.fronts ??= {})[k] = v;
  return v - was;
}
export const frontSwing = (m: Mission): { win: number; lose: number; force: string } => ({ force: m.foe ?? 'army', ...frontSwing0(m) });
const frontSwing0 = (m: Mission) => (m.type === 'scrap' ? { win: 0, lose: 0 } : m.foe === 'third' ? { win: ECON.thirdPush, lose: 1 } : m.type === 'story' ? { win: ECON.frontStory[0], lose: ECON.frontStory[1] } : { win: Math.round((m.diff + 1) * ECON.frontWin * 10) / 10, lose: Math.round(m.diff * ECON.frontLose * 10) / 10 });
/** The last story contract is the one place the main character can die. */
export const lastStory = (m: Mission) => !!m.story && m.story >= ECON.storyWeeks.length;
export const leadSafe = (c: Campaign, m: Mission) => !!c.lead && !c.lead.fell && !lastStory(m);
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
  const mine: ArmyDef = { ship: true, squads: c.squads.filter(s => sel.squads.includes(s.id) && s.suits > 0).map(s => ({ ref: s.id, name: s.name, variant: s.variant, suits: s.suits, rank: s.rank, elite: s.elite, ai: s.ai, aggr: s.aggr, gen: c.gens[s.variant], xp: s.xp, gains: s.gains, grow: s.grow })),
    heroes: c.heroes.filter(h => sel.heroes.includes(h.id) && heroReady(h)).slice(0, c.hq).map((h, _i, all) => { const d = heroDef(h), mine = h.id === c.lead?.id, md = aceMods(c, h, all.map(q => q.id)); if (!mine && !md.att && !md.def) return d; return { ...d, spec: { ...d.spec, attMod: d.spec.attMod + md.att, defMod: d.spec.defMod + md.def }, ...(mine ? { lead: leadSafe(c, m), fate: lastStory(m) ? leadFate(c) : 0 } : {}) }; }) }; // Headquarters sets how many aces can fly in one mission
  const plan = c.easy ? m.squads.slice(0, Math.max(2, Math.ceil(m.squads.length * 0.75))) : m.squads; // easier setting: a quarter fewer enemy squads
  const foe: ArmyDef = { ship: m.type !== 'scrap' && m.foe !== 'third', squads: plan.map((p, i) => sqDef(p, i, r)), heroes: m.rivals.map(id => c.rivals.find(h => h.id === id)).filter((h): h is Hero => !!h && heroReady(h)).map(h => ({ ...heroDef(h), flee: !!h.third })) };
  const s: BattleSetup = { seed: m.seed, terrain, type: m.type, armies: [mine, foe], fx: true, cmdAI: [false, true], smart: [true, true],
    stance: [({ hold: 'hold', capture: 'objective', scrap: 'objective' } as Partial<Record<MType, Stance>>)[m.type] ?? 'advance', 'advance'] };
  if (m.type === 'capture') s.cps = [[W / 2, H / 2], [W / 2, 120], [W / 2, H - 120]];
  if (m.type === 'scrap') {
    s.piles = []; s.events = [];
    for (const loot of m.piles ?? []) { let x = 0, y = 0, n = 0; do { x = r.range(300, W - 110); y = r.range(50, H - 50); } while ((inBld(terrain, x, y, 14) || s.piles.some(p => Math.hypot(p.x - x, p.y - y) < 40)) && n++ < 40); s.piles.push({ x, y, loot }); }
    const gang = (n: number, rank: number, elite: boolean) => ({ ship: false, heroes: [], squads: Array.from({ length: n }, (_, i) => sqDef({ variant: i ? r.pick(VAR_KEYS.filter(v => v !== 'B' && v !== 'T')) : 'A', rank: rank + r.int(2), elite: elite && i === 0 }, i, r, 'x')) });
    if (m.event === 'scavengers') s.events.push({ t: r.range(60, 120), army: gang(3, 0, false), msg: 'Scavengers have turned up to fight over the scrap!' });
    if (m.event === 'ambush') s.events.push({ t: r.range(70, 130), army: gang(5 + Math.floor(c.week / 5), 1, true), msg: 'Ambush! An enemy patrol is moving in.' });
    if (m.event === 'turrets') { const cx = r.range(480, W - 200), cy = r.range(150, H - 150); foe.turrets = [[cx - 30, cy - 30], [cx + 30, cy - 30], [cx - 30, cy + 30], [cx + 30, cy + 30]]; }
  }
  const tf = (m.third ?? []).map(id => c.rivals.find(h => h.id === id)).filter((h): h is Hero => !!h && heroReady(h));
  if (tf.length) (s.events ??= []).push({ t: r.range(ECON.thirdAt[0], ECON.thirdAt[1]), side: 2, edge: r.chance(0.5) ? 'top' : 'bottom', army: { ship: false, squads: [], heroes: tf.map(heroDef) }, msg: 'A third force has broken into the battle. It is attacking both sides' });
  return s;
}
