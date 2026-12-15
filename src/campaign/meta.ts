// Upgrades bought between runs. They are kept outside the campaign save, paid for with the points a finished run earns,
// and copied into each new campaign as `Campaign.meta` so a run plays the same from its own save.
import type { Campaign } from '../core/types';

export interface MetaDef {
  /** Name and what a level does. */
  n: string; d: (l: number) => string;
  /** Price of each level, in points. */
  cost: number[];
}
export const EVADE = [0, 0.6, 0.4, 0.2];
/** What the main character is born as, by the level of the Bloodline upgrade. Everyone starts as an ordinary person. */
export const ORIGINS = ['Natural', 'Enhanced', 'Coordinator', 'Awakened', 'Innovator', 'True Innovator'];
export const META: Record<string, MetaDef> = {
  funds: { n: 'War chest', cost: [2, 3, 4, 5, 6], d: l => `The army starts with ${(l * 10000).toLocaleString()} more funds.` },
  len: { n: 'Longer war', cost: [4, 6, 8], d: l => `${l * 2} more contracts before the final battle.` },
  ace: { n: 'Fast track', cost: [3, 5, 7], d: l => `Road to Ace progress ${l * 25}% faster for every squad.` },
  gen: { n: 'Newer suits', cost: [10, 20], d: l => `Every squad starts in Gen ${l + 1} suits.` },
  forge: { n: 'Machine generation', cost: [6, 10, 16, 24], d: l => `Custom suits are built as Gen ${l + 1}.${l === 3 ? ' Unlocks Gen 4 gear: blade drones, barrier drones, rending claws.' : l === 4 ? ' Unlocks Gen 5 gear: beam drones, the tail blade.' : ''}` },
  stat: { n: 'Bloodline', cost: [4, 6, 8, 10, 12], d: l => `${ORIGINS[l]}: the main character's six stats are ${l} higher when they become an Ace.` },
  cap: { n: 'Beyond the limit', cost: [6, 8, 10, 12], d: l => `Your pilots' stats can go ${l} above the usual limit.` },
  evade: { n: 'Untouchable', cost: [8, 12, 16], d: l => `Squads cannot hit the main character while their Focus is above ${Math.round(EVADE[l] * 100)}%. Enemy aces still can.` },
};
export const META_KEYS = Object.keys(META);
/** What is kept between runs: points earned, and the level bought of each upgrade. */
export interface MetaSave { pts: number; up: Record<string, number> }
export const blankMeta = (): MetaSave => ({ pts: 0, up: {} });
/** Buy the next level of an upgrade. Returns why not, or '' when bought. */
export function buyMeta(m: MetaSave, k: string): string {
  const D = META[k], lv = m.up[k] ?? 0; if (!D) return 'No such upgrade';
  if (lv >= D.cost.length) return 'That upgrade is at its highest level';
  if (m.pts < D.cost[lv]) return `That costs ${D.cost[lv]} points. You have ${m.pts}.`;
  m.pts -= D.cost[lv]; m.up[k] = lv + 1; return '';
}
/**
 * The points a finished run is worth: one for each contract won, three for reaching the final battle, ten for winning it,
 * and one for each ace alive at the end. A run that ended in defeat still pays for what it did.
 */
export function runPoints(c: Campaign): { n: number; lines: [string, number][] } {
  const won = c.run?.won ?? 0, reached = !!c.over, aces = c.heroes.length;
  const lines: [string, number][] = [['Contracts won', won], ['Reached the final battle', reached ? 3 : 0], ['Won the final battle', c.over === 'won' ? 10 : 0], ['Aces alive at the end', aces]];
  return { n: lines.reduce((a, l) => a + l[1], 0), lines };
}
