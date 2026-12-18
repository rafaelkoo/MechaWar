// Picks lines from the story script so that a run reads fresh: a line is not used twice in one run, and the
// lines seen in the last runs (MetaSave.seen) come last. Lines are stored filled in, in English; the
// translator finds their Chinese from the script (i18n.ts `storyLines`).
import { FACTIONS, RNG } from '../core/config';
import type { Campaign } from '../core/types';
import { SCRIPT, type Line } from './script';

export const PREMISES = ['water', 'elevator', 'retreat', 'proxy', 'winter'] as const;
export type Premise = (typeof PREMISES)[number];
/** How many line ids are remembered across runs. */
export const SEEN_MAX = 60;

/** The campaign's story state, created the first time it is needed (old saves get one too). */
export function storyOf(c: Campaign) {
  if (!c.story) c.story = { premise: PREMISES[Math.abs(c.seed) % PREMISES.length], used: [], seen: [] };
  return c.story;
}
/** Which way the war record leans: Blood, Mercy, or neither. */
export function leanOf(c: Campaign): 'blood' | 'mercy' | 'neutral' {
  const r = c.record; if (!r) return 'neutral';
  const b = r.blood / 10, m = r.mercy / 5;
  return b >= m + 1 ? 'blood' : m >= b + 1 ? 'mercy' : 'neutral';
}
/** The names the script's {ours} and {foe} stand for in this campaign. */
export function sides(c: Campaign) {
  const s = storyOf(c), mine = c.faction === 1 ? 1 : 0;
  return { ours: s.ours || FACTIONS[mine].n, foe: s.foe || FACTIONS[1 - mine].n };
}
export function fillIn(t: string, vars: Record<string, string | undefined>) { return t.replace(/\{(\w+)\}/g, (all, k: string) => vars[k] ?? all); }

/** Lines of a section that fit: a tag the context names must match (or be 'any'); tags the context does not name are ignored. */
export function fits(sec: string, ctx: Record<string, string | undefined>): Line[] {
  return (SCRIPT[sec] ?? []).filter(l => Object.entries(l.tags).every(([k, v]) => ctx[k] === undefined || v === 'any' || v === ctx[k]));
}
export interface Picked { id: string; text: string }
/**
 * One line from a section: unused in this run first, then not seen in recent runs, then the one seen longest ago.
 * `mark` records it as used now (leave it off for a line that is only being offered, like a mission's reason on the board).
 */
export function pickLine(c: Campaign, sec: string, ctx: Record<string, string | undefined>, vars: Record<string, string | undefined>, r: RNG, opt: { mark?: boolean; avoid?: Iterable<string> } = {}): Picked | null {
  const s = storyOf(c), have = (l: Line) => [...l.en.matchAll(/\{(\w+)\}/g)].every(([, k]) => k === 'ours' || k === 'foe' || vars[k] !== undefined);
  const all = fits(sec, ctx).filter(have); if (!all.length) return null; // a line that names someone who is not there is left out
  const avoid = new Set([...s.used, ...(opt.avoid ?? [])]);
  const fresh = all.filter(l => !avoid.has(l.id));
  const pool = fresh.length ? fresh : all;
  const notSeen = pool.filter(l => !s.seen.includes(l.id));
  let pick: Line;
  if (notSeen.length) pick = r.pick(notSeen);
  else { const age = (l: Line) => s.seen.indexOf(l.id); pick = pool.reduce((a, l) => (age(l) < age(a) ? l : a)); } // the one seen longest ago
  if (opt.mark !== false) use(c, pick.id);
  const { ours, foe } = sides(c);
  return { id: pick.id, text: fillIn(pick.en, { ours, foe, ...vars }) };
}
export function use(c: Campaign, id: string) { const s = storyOf(c); if (!s.used.includes(id)) s.used.push(id); }
/** At the end of a run: what it used goes to the front of the cross-run memory. */
export function remember(seen: string[] | undefined, used: string[]): string[] { return [...(seen ?? []).filter(x => !used.includes(x)), ...used].slice(-SEEN_MAX); }
