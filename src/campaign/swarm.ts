// The swarm battle (main menu): every ace ever kept between runs flies again, in the suit they had then,
// with a fixed army of veteran squads, against endless waves. Nothing here touches the campaign save.
import { GEN_MAX, RNG, SWARM, VARIANTS, shipSpecOf } from '../core/config';
import type { ArmyDef, HeroDef, Life, PilotSnap, SquadDef, Stats, VarKey } from '../core/types';
import type { BattleSetup } from '../sim/battle';
import { genTerrain } from '../sim/terrain';
import { heroDef, newCampaign, newHero, startShip, suitSpec } from './state';
import { typicalGains } from '../core/levels';
import { SQUAD_RANK_XP } from '../core/config';

export interface SwarmAce { human?: number; hl?: number; id?: string; key: string; name: string; rank: number; lineage: PilotSnap['lineage']; gen: number; stats: Stats; parts?: PilotSnap['parts']; lead: boolean; from: string; mentor?: { id: string; name: string } }
/** A pilot of a life recorded before stats were kept: an ordinary ace for their rank. */
const plain = (rank: number): Stats => (rank >= 5 ? { re: 9, pi: 9, sh: 9, me: 9, en: 9, co: 5 } : { re: 7, pi: 7, sh: 7, me: 7, en: 7, co: 4 });
/** Every ace kept in the finished lives, each once (by name), main characters first, the latest life first. */
export function swarmRoster(lives: Life[]): SwarmAce[] {
  const out: SwarmAce[] = [], seen = new Set<string>();
  const add = (a: SwarmAce) => { if (seen.has(a.name)) return; seen.add(a.name); out.push(a); };
  const rev = [...lives].reverse();
  for (const l of rev) {
    const p = l.pilot, s = p ?? (l.suit ? { lineage: l.suit.lineage, gen: l.suit.gen } : null);
    if (s) add({ id: l.id, key: `${l.id}:lead`, name: l.name, rank: p?.rank ?? 4, lineage: s.lineage, gen: s.gen, stats: p ? { ...p.stats } : plain(4), parts: p?.parts, human: p?.human, hl: p?.hl, lead: true, from: l.name, mentor: l.mentor ? { id: l.mentor.id, name: l.mentor.name } : undefined });
  }
  for (const l of rev) for (const a of l.aces ?? []) add({ key: `${l.id}:${a.name}`, name: a.name, rank: a.rank, lineage: a.lineage, gen: a.gen, stats: { ...a.stats }, parts: a.parts, human: a.human, hl: a.hl, lead: false, from: l.name });
  return out;
}
/** The parts a kept ace flies with in the swarm and the arena (standard weapons Mk II for lives kept before parts were). */
export function aceParts(a: SwarmAce) { const c = newCampaign('Swarm', 0, 1), h = newHero(c, a.name, Math.max(4, a.rank), { ...a.stats }, a.lineage, '#fff', false); h.suit.gen = Math.max(1, Math.min(GEN_MAX, a.gen)); if (a.parts) h.suit.parts = { ...a.parts }; else Object.assign(h.suit.parts, { head: 2, gen: 2, legs: 2, w1t: 2, w2t: 2 }); if (!suitSpec(h.pilot, h.suit).ok) h.suit.parts.bp = ''; return h.suit.parts; }
/** A kept ace as they flew: their suit's generation and parts (parts from before parts were kept: standard weapons, Mk II). */
export function swarmHero(a: SwarmAce, i: number, bonded = false): HeroDef {
  const st = { ...a.stats };
  if (bonded) { st.me += 1; st.sh += 1; st.re += 1; }
  const c = newCampaign('Swarm', 0, 1 + i), h = newHero(c, a.name, Math.max(4, a.rank), st, a.lineage, '#7dd3fc', false);
  h.suit.gen = Math.max(1, Math.min(GEN_MAX, a.gen));
  if (a.parts) h.suit.parts = { ...a.parts }; else Object.assign(h.suit.parts, { head: 2, gen: 2, legs: 2, w1t: 2, w2t: 2 });
  if (!suitSpec(h.pilot, h.suit).ok) h.suit.parts.bp = ''; // a pack that no longer fits is left behind
  h.set.ai = true; h.set.pursuit = 'judge';
  return { ...heroDef(h), ref: `ace${i}`, human: a.human, hl: a.hl };
}
/** The swarm battle. `breaker` is the ace the AI sends into the core: the latest main character, or the first ace. */
export function swarmSetup(lives: Life[], seed: number, meta: Record<string, number> = {}): { setup: BattleSetup; aces: SwarmAce[] } {
  const aces = swarmRoster(lives), r = new RNG(seed);
  const bonded = new Set<string>();
  for (const s of aces) if (s.mentor) {
    const t = aces.find(q => (q.id && q.id === s.mentor!.id) || q.name === s.mentor!.name);
    if (t) { bonded.add(s.key); bonded.add(t.key); }
  }
  const heroes = aces.map((a, i) => swarmHero(a, i, bonded.has(a.key)));
  const squads: SquadDef[] = [];
  for (const [v, n] of Object.entries(SWARM.army) as [VarKey, number][]) for (let i = 0; i < n; i++)
    squads.push({ ref: `s${squads.length}`, name: `${VARIANTS[v].name} ${i + 1}`, variant: v, suits: 5, rank: SWARM.rank, gen: SWARM.gen, xp: SQUAD_RANK_XP[SWARM.rank - 1], gains: typicalGains(v, SWARM.rank), ai: true, aggr: 1, elite: i === 0 && v === 'A' ? { name: 'Commander', co: 5 } : null });
  const mine: ArmyDef = { ship: true, shipSpec: shipSpecOf(startShip(meta)), squads, heroes }, foe: ArmyDef = { ship: true, squads: [], heroes: [] };
  const setup: BattleSetup = { seed, terrain: genTerrain(seed, false, SWARM.w), type: 'swarm', armies: [mine, foe], fx: true, cmdAI: [false, true], smart: [true, true], stance: ['protect', 'allout'], swarm: { breaker: heroes[0]?.ref ?? '' } };
  void r;
  return { setup, aces };
}
