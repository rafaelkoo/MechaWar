// Levelling: which stats a unit gains depends on how it has been fighting.
// Every unit keeps a running "growth record" (damage dealt by type, damage taken, shots avoided...).
// On each level-up the points go to the stats with the biggest records, and those records are halved.
import type { Stats, VarKey } from './types';

export type StatKey = keyof Stats;
export const SQUAD_KEYS: StatKey[] = ['sh', 'me', 're', 'en'];
export const HERO_KEYS: StatKey[] = ['sh', 'me', 're', 'en', 'pi', 'co'];
export const SQUAD_POINTS = 3, SQUAD_STAT_CAP = 9, TOUGH_HP = 0.06;
export const newGrow = (): Stats => ({ re: 0, pi: 0, sh: 0, me: 0, en: 0, co: 0 });
/** What a squad of this type typically learns: used for enemy squads and as the tie-breaker. */
export const VAR_GROW: Record<VarKey, StatKey[]> = { A: ['sh', 'sh', 're'], M: ['me', 'me', 'en'], H: ['sh', 'en', 'en'], S: ['sh', 'sh', 're'], B: ['sh', 'sh', 'en'], T: ['en', 're', 'sh'] };
export const typicalGains = (v: VarKey, rank: number): StatKey[] => Array.from({ length: rank * SQUAD_POINTS }, (_, i) => VAR_GROW[v][i % 3]);
export function squadStats(gains: StatKey[], bonus = 0): Stats {
  const s: Stats = { re: 3 + bonus, pi: 3 + bonus, sh: 3 + bonus, me: 3 + bonus, en: 3 + bonus, co: 0 };
  for (const k of gains) s[k]++;
  return s;
}
/** Picks n stat points from the growth record. Mutates grow (the chosen records are halved). */
export function allocate(grow: Stats, n: number, keys: StatKey[], st: Stats, cap: number, fallback: StatKey[]): StatKey[] {
  const out: StatKey[] = [], have = (k: StatKey) => Math.floor(st[k]) + out.filter(x => x === k).length;
  for (let i = 0; i < n; i++) {
    let best: StatKey | null = null, bv = 0;
    for (const k of keys) if (have(k) < cap && grow[k] > bv) { bv = grow[k]; best = k; }
    best ??= fallback.find(k => have(k) < cap) ?? keys.find(k => have(k) < cap) ?? null;
    if (!best) break;
    out.push(best); grow[best] *= 0.5;
  }
  return out;
}
export const STAT_LABEL: Record<StatKey, string> = { sh: 'Shooting', me: 'Melee', re: 'Reaction', en: 'Toughness', pi: 'Piloting', co: 'Command' };
export const gainsText = (ks: StatKey[]): string => { const m = new Map<StatKey, number>(); for (const k of ks) m.set(k, (m.get(k) || 0) + 1); return [...m].map(([k, n]) => `+${n} ${STAT_LABEL[k]}`).join(', '); };
