// Upgrades bought between runs. They are kept outside the campaign save, paid for with the points a finished run earns,
// and copied into each new campaign as `Campaign.meta` so a run plays the same from its own save.
import { remember } from '../story/deck';
import { mkName, ECON, HUMAN, WAR, SQUAD_RANK_NAMES } from '../core/config';
import type { Campaign } from '../core/types';

export interface MetaDef {
  /** Name and what a level does. */
  n: string; d: (l: number) => string;
  /** Price of each level, in points. */
  cost: number[];
  /** The war level that must have been won before a level can be bought (0 = none), by level. */
  needWar?: number[];
  /** Another upgrade that must be at least this level first, by level. */
  needUp?: { k: string; lv: number[] };
}
export const EVADE = [0, 0.6, 0.4, 0.2];
/** What each squad generation past Gen 3 gives, in a sentence. */
export const SQ_NEW: Record<number, string> = { 4: 'Gen 4 squads: health +60%, armour +3, damage +30%.', 5: 'Gen 5 squads: health +80%, armour +4, damage +40%, stat limit +1.', 6: 'Gen 6 squads: health ×2, armour +5, damage +50%.' };
/** What the main character is born as, by the level of the Bloodline upgrade. Everyone starts as an ordinary person. */
export const ORIGINS = ['Natural', 'Enhanced', 'Coordinator', 'Awakened', 'Innovator', 'True Innovator'];
/** What each generation adds, in a sentence. Gen 6 and later need a war level won: Gen 5+N needs war level N. */
export const GEN_NEW: Record<number, string> = {
  4: 'Unlocks Gen 4 gear: blade drones, barrier drones, rending claws, the beam lance.', 5: 'Unlocks Gen 5 gear: beam drones, the tail blade.',
  6: 'Gen 6 suits carry the Limiter release. Unlocks the heat whip.', 7: 'Gen 7 suits add Overdrive. Unlocks the rail cannon.', 8: 'Gen 8 suits add the Neural link. Unlocks the twin beam rifle.', 9: 'Gen 9 suits add Awakening.', 10: 'Gen 10 suits add the Resonance field and the Sweep beam.',
};
export const META: Record<string, MetaDef> = {
  funds: { n: 'War chest', cost: [2, 3, 4, 5, 6], d: l => `The army starts with ${(l * 10000).toLocaleString()} more funds.` },
  len: { n: 'Longer war', cost: [4, 6, 8], d: l => `${l * 2} more contracts before the final battle.` },
  ace: { n: 'Fast track', cost: [3, 5, 7], d: l => `Road to Ace progress ${l * 25}% faster for every squad.` },
  gen: { n: 'Newer suits', cost: [10, 20, 30, 40, 50], needUp: { k: 'sqgen', lv: [0, 0, 1, 2, 3] }, d: l => `Every squad starts in Gen ${l + 1} suits.` },
  sqgen: { n: 'Mass-production line', cost: [12, 20, 30], needWar: [1, 3, 5], d: l => `Squad suits can be researched up to Gen ${3 + l}.${SQ_NEW[3 + l] ? ' ' + SQ_NEW[3 + l] : ''}` },
  sqlv: { n: 'Veteran cadre', cost: [8, 14, 22], d: l => `Squads can reach level ${5 + l} (${SQUAD_RANK_NAMES[5 + l]}), and each squad stat can go up to ${9 + l}.` },
  forge: { n: 'Machine generation', cost: [6, 10, 16, 24, 34, 46, 60, 76, 94], needWar: [0, 0, 0, 0, 1, 2, 3, 4, 5], d: l => `Custom suits are built as Gen ${l + 1}, and every new ace's Piloting is ${l} higher.${GEN_NEW[l + 1] ? ' ' + GEN_NEW[l + 1] : ''}` },
  stat: { n: 'Training regime', cost: [4, 6, 8, 10, 12], d: l => `The main character's six stats are ${l} higher when they become an Ace.` },
  ty1: { n: 'Type: Enhanced', cost: [HUMAN.unlock[1]], d: () => 'The main character can be made an Enhanced. ' + HUMAN.lv[1][0] },
  ty2: { n: 'Type: Coordinator', cost: [HUMAN.unlock[2]], d: () => 'The main character can be made a Coordinator. ' + HUMAN.lv[2][0] },
  ty3: { n: 'Type: Awakened', cost: [HUMAN.unlock[3]], d: () => 'The main character can be made an Awakened. ' + HUMAN.lv[3][0] },
  ty4: { n: 'Type: Innovator', cost: [HUMAN.unlock[4]], d: () => 'The main character can be made an Innovator. ' + HUMAN.lv[4][0] },
  ty5: { n: 'Type: True Innovator', cost: [HUMAN.unlock[5]], needWar: [4], needUp: { k: 'ty4', lv: [1] }, d: () => 'The main character can be made a True Innovator. ' + HUMAN.lv[5][0] },
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map(i => [`sp${i}`, { n: `${HUMAN.names[i]} specialty: ${HUMAN.spec[i]}`, cost: [...HUMAN.specCost], ...(i ? { needUp: { k: `ty${i}`, lv: [1, 1] } } : {}), d: (l: number) => `Level ${l + 1}: ${HUMAN.lv[i][l]}` } as MetaDef])),
  cap: { n: 'Beyond the limit', cost: [6, 8, 10, 12], d: l => `Your pilots' stats can go ${l} above the usual limit.` },
  yard: { n: 'Shipyard', cost: [8, 16], d: l => `Every mothership part starts at Mk ${'I'.repeat(Math.min(3, l + 1))}.` },
  evade: { n: 'Untouchable', cost: [8, 12, 16], d: l => `Squads cannot hit the main character while their Focus is above ${Math.round(EVADE[l] * 100)}%. Enemy aces still can.` },
};
export const META_KEYS = Object.keys(META);
/** What is kept between runs: points earned, and the level bought of each upgrade. */
/** `war` is the highest war level opened so far. */
export interface MetaSave { /** Story line ids used in the last runs, oldest first (story/deck.ts). */ seen?: string[]; pts: number; up: Record<string, number>; war?: number; /** Fused talents found in any run: their recipes are shown from then on. */ fused?: string[];
  /** Weapon parts sold to the shop's workshop, by weapon: past `WRES.mk2`/`mk3` its Mk II/III are always on sale. */ wres?: Record<string, number> }
/** Why the next level of an upgrade cannot be bought yet because of the war level, or ''. */
export const warLock = (m: MetaSave, k: string) => { const D = META[k], lv = m.up[k] ?? 0, need = D?.needWar?.[lv] ?? 0, up = D?.needUp, ul = up?.lv[lv] ?? 0; return need && (m.war ?? 0) <= need ? `Win war level ${need} first.` : up && ul && (m.up[up.k] ?? 0) < ul ? `Needs ${META[up.k].n} level ${ul} first.` : ''; };
export const blankMeta = (): MetaSave => ({ pts: 0, up: {} });
/** Buy the next level of an upgrade. Returns why not, or '' when bought. */
export function buyMeta(m: MetaSave, k: string): string {
  const D = META[k], lv = m.up[k] ?? 0; if (!D) return 'No such upgrade';
  if (lv >= D.cost.length) return 'That upgrade is at its highest level';
  const lock = warLock(m, k); if (lock) return lock;
  if (m.pts < D.cost[lv]) return `That costs ${D.cost[lv]} points. You have ${m.pts}.`;
  m.pts -= D.cost[lv]; m.up[k] = lv + 1; return '';
}
/**
 * The points a finished run is worth: one for each contract won, three for reaching the final battle, ten for winning it,
 * and one for each ace alive at the end. A run that ended in defeat still pays for what it did. A war level adds a share on top.
 */
/**
 * Points for a finished run (16 Dec: cut by about half, Rafael: "it goes a bit too fast").
 * `step` points for every `every` contracts won, `reach` for reaching the final battle, `win` for winning it, one for each ace alive at the end up to `aceMax`.
 */
export const RUN_PTS = { every: 5, step: 4, reach: 3, win: 8, aceMax: 3 };
/** Points already earned by the contracts won so far, and how many more wins until the next step. */
export const runSoFar = (c: Campaign) => { const won = c.run?.won ?? 0; return { pts: Math.floor(won / RUN_PTS.every) * RUN_PTS.step, next: RUN_PTS.every - (won % RUN_PTS.every) }; };
export function runPoints(c: Campaign): { n: number; lines: [string, number][] } {
  const won = c.run?.won ?? 0, reached = !!c.over, aces = Math.min(RUN_PTS.aceMax, c.heroes.length), L = c.war ?? 0;
  const lines: [string, number][] = [[`Every ${RUN_PTS.every} contracts won`, Math.floor(won / RUN_PTS.every) * RUN_PTS.step], ['Reached the final battle', reached ? RUN_PTS.reach : 0], ['Won the final battle', c.over === 'won' ? RUN_PTS.win : 0], [`Aces alive at the end (up to ${RUN_PTS.aceMax})`, aces]];
  const g = c.lead && !c.lead.fell ? c.lead.talents ?? {} : {}, pop = g.icon ? 8 : (g.popular ?? 0) * 2; if (pop) lines.push([g.icon ? 'Living legend' : 'Poster pilot', pop]);
  if (L) lines.push([`War level ${L}`, Math.round(lines.reduce((a, l) => a + l[1], 0) * WAR.pts * L)]);
  return { n: lines.reduce((a, l) => a + l[1], 0), lines };
}
/** The war level a won run opens: the one above it, when there is one. 0 when it opens nothing. */
export const warOpens = (c: Campaign) => (c.over === 'won' && (c.war ?? 0) < WAR.max ? (c.war ?? 0) + 1 : 0);
/** A finished run is paid once: its points, and the next war level when it was won. */
export function settleRun(m: MetaSave, c: Campaign) { m.seen = remember(m.seen, c.story?.used ?? []); m.pts += runPoints(c).n; m.war = Math.max(m.war ?? 0, warOpens(c)); }
/** What a war level adds to the enemy, as sentences. */
export function warText(L: number): string[] {
  if (!L) return ['The ordinary war. Both armies start as recruits, and aces rise from squads that fight well.'];
  const out = [`The enemy has ${WAR.aces[L]} ${WAR.aces[L] === 1 ? 'ace' : 'aces'} from the first week. Every enemy ace flies a Gen ${WAR.aceGen[L]} suit with ${mkName(WAR.aceParts[L])} parts, and each of their stats is ${WAR.aceStat[L]} higher.`];
  if (WAR.aceGen[L] >= 4) out.push(`Their Gen ${WAR.aceGen[L]} suits carry the gear of that generation: ${WAR.aceGen[L] >= 5 ? 'beam drones, tail blades, ' : ''}blade drones, barrier drones, rending claws.`);
  out.push(`Enemy squads: ${Math.round(WAR.count * L * 100)}% more of them, suits ${WAR.sqGen[L]} ${WAR.sqGen[L] === 1 ? 'generation' : 'generations'} newer (Gen 3 at most).`);
  if (WAR.perMission[L]) out.push('One more enemy ace can turn up in a contract.');
  out.push(`Contracts and reward money pay ${Math.round(ECON.warPay * L * 100)}% more, and the war starts with ${(ECON.warStart * L).toLocaleString('en-GB')} more funds.`);
  out.push(`Contract part rewards come ${L >= 4 ? 'two or three grades' : 'one grade'} better${WAR.armTop[L] >= 4 ? `, up to ${mkName(WAR.armTop[L])}` : ''}. Mk III is in the shop from week 1${WAR.armTop[L] >= 4 ? `, and ${WAR.armTop[L] >= 5 ? 'Mk IV and Mk V' : 'Mk IV'} later` : ''}. Wrecks leave ${Math.round(WAR.salvage * L * 100)}% more weapon parts${L >= 2 ? ', and an enemy ace\'s weapon comes one Mk better' : ''}.`);
  if (L >= 3) out.push('Top-tier contracts also give a piece of gear made for your newest suit\'s generation (Gen 4 and later).');
  out.push(`The third force flies Gen ${WAR.thirdGen[L]} suits.`, `A finished run pays ${Math.round(WAR.pts * L * 100)}% more points.`);
  return out;
}
