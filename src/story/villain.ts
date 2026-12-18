// The main villain: one enemy ace who becomes the main character's nemesis. Locked after contract 3 (an avenger who swore
// to kill them, or an enemy ace who lived through two clashes with them), otherwise a zealot shows up at contract 5.
// Each clash they survive may bring them back in a newer suit; they always fly in the final battle.
import { LINEAGES, RNG } from '../core/config';
import type { BattleResult, Campaign, Hero, Lineage, Mission } from '../core/types';
import { RIVAL_COLS, genCeil, newHero, pilotName, warKit } from '../campaign/state';
import { fullLead, voice } from '../campaign/life';
import { fits, sides, storyOf } from './deck';

export type Arch = 'avenger' | 'mirror' | 'zealot';
export const VIL = { lockAt: 3, zealotAt: 5, clashes: 2, upgrade: 0.4, show: 0.5, doubt: 0.5 };
const PATH_TAG = { disable: 'disarm', kill: 'kill' } as const;

export function villainOf(c: Campaign): Hero | undefined { const v = c.story?.vil; return v ? c.rivals.find(h => h.id === v.id) : undefined; }
const pathTag = (c: Campaign) => (c.lead?.path ? PATH_TAG[c.lead.path] : 'none');

/** Lines spoken about the villain, in the main character's story. */
function say(c: Campaign, sec: string, extra: Record<string, string | undefined> = {}, ctx: Record<string, string> = {}, who?: Hero) {
  const v = c.story?.vil, h = who ?? villainOf(c); if (!v || !h) return false;
  return voice(c, sec, { villain: h.pilot.name, ...extra }, { arch: v.arch, ...ctx });
}

/** After every battle: count clashes, lock the villain when it is time, and write what happened to them. */
export function villainAfter(c: Campaign, m: Mission, res: BattleResult) {
  const L = fullLead(c), s = storyOf(c); if (!L || (L.end && !m.final)) return;
  const ref = L.id || L.squad || '', mine = res.units.some(u => u.side === 0 && u.ref === ref);
  const r = new RNG((c.seed ^ (c.week * 6151)) | 0);
  // clashes: an enemy ace in the same battle as the main character
  if (mine) for (const u of res.units) if (u.side === 1 && u.type === 'hero') { const clash = (s.clash ??= {}); clash[u.ref] = (clash[u.ref] ?? 0) + 1; }
  const v = s.vil, h = villainOf(c) ?? (v ? (c.picks ?? []).flatMap(p => (p.kind === 'prisoner' && p.hero.id === v.id ? [p.hero] : []))[0] ?? c.heroes.find(q => q.id === v.id) : undefined);
  if (v) {
    if (!h || v.fate) return;
    const there = res.units.find(u => u.side === 1 && u.type === 'hero' && u.ref === h.id);
    if (there) {
      v.met++;
      // a friend killed by the villain
      for (const d of res.duels) if (d.win === h.id && d.kind === 'destroyed') { const f = L.bonds?.[d.lose]; if (f && f.lost === c.week) say(c, 'villain.killfriend', { friend: f.name }, {}, h); }
      const fate: 'killed' | 'captured' | 'escaped' = h.status === 'dead' ? 'killed' : there.surr ? 'captured' : 'escaped';
      if (m.final || fate === 'killed') { v.fate = fate; say(c, 'villain.finalresult', {}, { outcome: fate }, h); }
      else if (fate === 'captured') say(c, 'villain.spared', {}, {}, h);
      else {
        if (h.suit.gen < genCeil(c) && r.chance(VIL.upgrade)) { h.suit.gen++; h.history.push(`Week ${c.week}: came back in a Gen ${h.suit.gen} suit`); say(c, 'villain.upgrade', {}, {}, h); }
        else say(c, 'villain.survive', {}, {}, h);
        if (L.path === 'disable' && r.chance(VIL.doubt)) say(c, 'villain.doubt', {}, { lean: c.record && c.record.mercy > 0 ? 'mercy' : 'any' }, h);
      }
    }
    return;
  }
  if (L.fell || L.end) return;
  const done = c.run?.done ?? 0; if (done < VIL.lockAt) return;
  const active = c.rivals.filter(q => q.status === 'active' && !q.third);
  let pick: Hero | undefined, arch: Arch | undefined;
  pick = active.find(q => q.avenges && q.pilot.scars.some(x => x.k === 'grudge' && x.vs === L.id)); if (pick) arch = 'avenger';
  if (!pick) { const best = active.filter(q => (s.clash?.[q.id] ?? 0) >= VIL.clashes).sort((a, b) => (s.clash![b.id] ?? 0) - (s.clash![a.id] ?? 0))[0]; if (best) { pick = best; arch = best.avenges ? 'avenger' : 'mirror'; } }
  if (!pick && done >= VIL.zealotAt) { pick = zealot(c, r); arch = 'zealot'; }
  if (!pick || !arch) return;
  if (s.villain && !c.rivals.concat(c.heroes).some(q => q.pilot.name === s.villain)) { pick.history.push(`Week ${c.week}: became known as ${s.villain}`); pick.pilot.name = s.villain; }
  pick.scouted = true; s.vil = { id: pick.id, arch, met: 0 };
  say(c, 'villain.origin'); say(c, 'villain.first');
  if (L.mentor) say(c, 'mentor.tie', { teacher: L.mentor.name });
}

/** A new enemy ace who hates hired guns: as strong as the war level allows. */
function zealot(c: Campaign, r: RNG): Hero {
  const lins = Object.keys(LINEAGES).filter(l => l !== 'fortress') as Lineage[], lin = r.pick(lins), f = LINEAGES[lin];
  const h = newHero(c, pilotName(r), 4, { re: 8 + r.int(3), pi: Math.max(f.req, 8 + r.int(2)), sh: 8 + r.int(3), me: 8 + r.int(3), en: 8 + r.int(3), co: 5 }, lin, RIVAL_COLS[c.rivals.length % RIVAL_COLS.length], true);
  warKit(c, h, r); h.history.push(`Week ${c.week}: took the field to end the mercenaries' war`); c.rivals.push(h);
  return h;
}

/** The villain shows up more than other aces, and always in the final battle. */
export function villainJoins(c: Campaign, m: Mission, r: RNG) {
  const h = villainOf(c); if (!h || h.status !== 'active' || m.rivals.includes(h.id) || m.type === 'scrap') return;
  if (m.final || (m.diff >= 2 && !h.pilot.injured && !h.suit.repair && r.chance(VIL.show))) m.rivals.push(h.id);
}

/** What the villain says before the final battle (not marked as used: it is shown on the mission panel). */
export function finalTalk(c: Campaign): string {
  const v = c.story?.vil, h = villainOf(c); if (!v || !h || h.status !== 'active') return '';
  const all = fits('villain.finaltalk', { arch: v.arch, path: pathTag(c) }); if (!all.length) return '';
  const l = all[Math.abs(c.seed) % all.length];
  const { ours, foe } = sides(c);
  return l.en.replace(/\{name\}/g, c.lead?.name ?? '').replace(/\{villain\}/g, h.pilot.name).replace(/\{foe\}/g, foe).replace(/\{ours\}/g, ours);
}
