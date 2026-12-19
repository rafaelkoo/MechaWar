// What a finished battle does to the campaign: pay, XP, ranks, scars and triumphs, rivals, salvage, the week turning over.
import { WAR, WEAPONS, HERO_WEAPONS, HERO_MELEE, WRES, TYPE, CMD_XP, EASY_SHARE, ECON, KILL_XP, LINEAGES, LINEAGE_KEYS, METHOD_NAMES, PROMOTE_XP, RANK_NAMES, RANK_POINTS, RANK_XP, RNG, RULES, SQUAD_RANK_XP, TRIUMPH_STEP, VARIANTS, clamp, PILOT_CAP } from '../core/config';
import type { BattleResult, Campaign, Hero, Lineage, Loot, Method, Mission, Pilot, Profile, Rec, UnitResult, VarKey } from '../core/types';
import { gearFor, lootGear, lootMks, partsOfMk, genBoard, tooEasy } from './missions';
import { leanOf, pickLine, use } from '../story/deck';
import { villainAfter } from '../story/villain';
import { ARB, arbAfter } from './arbiter';
import { missionSpot } from '../ui/screens';
import { fightReview, intentTurn, brinkPts, gift, huntPts, giftOf, lifeAfter, lifeBefore, lifeWeek, partOf, quickMul, talentOffer, tell } from './life';
import { fitFrame, takeFitNote } from './actions';
import { HERO_KEYS, SQUAD_KEYS, SQUAD_POINTS, SQUAD_STAT_CAP, STAT_LABEL, StatKey, VAR_GROW, allocate, gainsText, squadStats } from '../core/levels';
import { warMul, wresLevel, RIVAL_COLS, shipRepair, shipUpkeep, give, itemName, newHero, newPilot, newSquad, pilotName, recordEffects, roll, suitSpec, warKit, sqMaxRank, sqStatCap } from './state';

/** One row of the debrief's army table: what happened to a squad or an ace in this battle. */
export interface UnitLine { /** A wiped-out squad whose Road to Ace was kept: the main character flies in it. */ keep?: boolean; kind: 'sq' | 'ace'; name: string; type: string; was: number; now: number; back: number; lv0: number; lv1: number; ups: StatKey[]; kills: number; xp: number; hp?: number; out?: 'destroyed' | 'kia'; hurt?: boolean; notes: string[] }
export interface Report { captured?: number; units?: UnitLine[]; title: string; outcome: BattleResult['outcome']; why: string; sections: { h: string; lines: string[] }[]; money: [string, number][]; costs: [string, number][]; net: number; earned: number }
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const bountyOf = (rec: Rec) => sum(rec.kills.map((n, cls) => n * ECON.bounty[cls]));
const VAR_LINEAGE: Record<VarKey, Lineage> = { A: 'multilock', M: 'blade', H: 'fortress', S: 'marksman', B: 'fortress', T: 'general' };

/** Which suit lineage fits how this pilot has actually been fighting. */
/** A Natural's grit: a share more of every stat point, the spare part carried over. */
export function grit(p: Pilot, n: number): number { if ((p.human ?? -1) !== 0) return 0; p.gritAcc = (p.gritAcc ?? 0) + n * TYPE.grit[Math.max(1, Math.min(3, p.hl ?? 1)) - 1]; const g = Math.floor(p.gritAcc + 1e-9); p.gritAcc -= g; return g; }
export function lineageOf(p: Profile): Lineage {
  const d = p.dmg, tot = d.melee + d.rifle + d.sniper + d.artillery;
  if (p.battles < 1 || tot < 200) return 'general';
  if ((p.lock ?? 0) / tot >= 0.4) return 'multilock'; // fights by spreading fire over many targets with lock-on weapons
  if (d.melee / tot >= 0.5) return 'blade';
  if (d.sniper / tot >= 0.5) return 'marksman';
  if (d.artillery / tot >= 0.45 || p.taken / (p.taken + tot) > 0.5) return 'fortress';
  if (p.flank / tot >= 0.4) return 'raider';
  return 'general';
}
function nextTrait(p: Pilot): string | null {
  const d = p.profile.dmg, tot = d.melee + d.rifle + d.sniper + d.artillery || 1, pr = p.profile;
  const order: [string, boolean][] = [['Hunter', pr.heroKills >= 1], ['Unkillable', pr.lowHp >= 2], ['Duelist', d.melee / tot >= 0.5], ['Marksman', d.sniper / tot >= 0.4], ['Gunner', d.rifle / tot >= 0.5],
    ['Iron nerves', pr.shotAt > 100 && pr.dodged / pr.shotAt >= 0.7], ['Survivor', true], ['Iron nerves', true], ['Gunner', true]];
  for (const [t, ok] of order) if (ok && !p.traits.includes(t)) return t;
  return null;
}
/**
 * Applies every promotion a pilot has earned. Ranks reached during the battle already had their stat points
 * handed out in the field (ups); later ones are worked out here from the same growth record.
 * Players keep one free point per rank to place themselves; enemy aces get everything automatically.
 */
function rankUp(p: Pilot, lines: string[], auto: boolean, battleRank: number, ups: StatKey[], over = 0, mine = false) {
  const lim = () => (p.rank >= 5 ? (mine ? PILOT_CAP.legend : PILOT_CAP.foeLegend) : PILOT_CAP.ace) + over; // your Legends go higher than the enemy's
  const got = [...ups], put = (ks: StatKey[]) => { for (const k of ks) p.stats[k] = Math.min(lim(), Math.floor(p.stats[k]) + 1); };
  put(ups);
  while (p.rank < 5 && (p.rank < battleRank || p.xp >= RANK_XP[p.rank + 1])) {
    const field = p.rank < battleRank; p.rank++;
    if (!field) { const ks = allocate(p.grow, RANK_POINTS[p.rank] - 1, HERO_KEYS, p.stats, lim(), ['re', 'sh']); put(ks); got.push(...ks); }
    if (auto) { const ks = allocate(p.grow, 1, HERO_KEYS, p.stats, lim(), ['re', 'sh']); put(ks); } else p.points += 1 + grit(p, 1);
    if (p.rank === 4) p.path = p.killXP / Math.max(1, p.killXP + p.survXP) >= 0.6 ? 'ace' : 'elite';
    const name = p.rank === 4 ? (p.path === 'elite' ? 'Elite' : 'Ace') : RANK_NAMES[p.rank];
    let extra = '';
    if (p.rank === 2 || p.rank >= 4) { const t = nextTrait(p); if (t) { p.traits.push(t); extra = `, gained the trait ${t}`; } }
    lines.push(`${p.name} was promoted to ${name}${extra}`);
  }
  if (got.length) lines.push(`${p.name} grew from how they fought: ${gainsText(got)}${auto ? '' : p.points ? ` (and ${p.points} free point${p.points > 1 ? 's' : ''} to place)` : ''}`);
}
function fold(p: Pilot, u: UnitResult, diff: number) {
  const rec = u.rec, pr = p.profile; p.grow = u.grow;
  const kill = rec.killXP + rec.assistXP, surv = (RULES.takenXP * rec.taken) / u.maxHp + (rec.part && !u.destroyed ? ECON.surviveXP * Math.max(1, diff) : 0);
  p.killXP += kill; p.survXP += surv; p.xp += kill + surv; p.kills += sum(rec.kills);
  for (const m of Object.keys(pr.dmg) as Method[]) pr.dmg[m] += rec.dmg[m];
  pr.flank += rec.flank; pr.total += rec.total; pr.dodged += rec.dodged; pr.shotAt += rec.shotAt; pr.taken += rec.taken; pr.weak += rec.weak; pr.hits += rec.hits; pr.battles++; pr.heroKills += rec.heroKills.length; pr.lock = (pr.lock ?? 0) + (rec.lock ?? 0);
  if (rec.minHp < 0.2 && !u.destroyed) pr.lowHp++;
  return Math.round(kill + surv);
}
function scar(loser: Hero, winner: Hero | null, method: Method, kind: 'destroyed' | 'drove', r: RNG): string {
  const p = loser.pilot; let s: string;
  if (kind === 'drove' && winner) { const k = r.chance(0.5) ? 'grudge' : 'fear'; p.scars = p.scars.filter(x => !(x.vs === winner.id)); p.scars.push({ k, vs: winner.id, vsName: winner.pilot.name }); s = k === 'grudge' ? `now holds a grudge against ${winner.pilot.name}` : `now fears ${winner.pilot.name}`; }
  else if (r.chance(0.25) && !p.scars.some(x => x.k === 'augmented')) { p.scars.push({ k: 'augmented' }); p.stats.re = Math.min(12, p.stats.re + 2); p.stats.en = Math.max(1, p.stats.en - 2); s = 'came back augmented (Reaction +2, Endurance −2)'; }
  else if (!p.scars.some(x => x.k === 'adapted' && x.method === method)) { p.scars.push({ k: 'adapted', method }); s = `has adapted against ${METHOD_NAMES[method]} (+2 defence against it)`; }
  else return '';
  if (p.scars.length > 4) p.scars.shift();
  return s;
}
/** Deeds that earn a free stat point every time they happen, on both sides. */
export const FEATS: Record<string, string> = { acekill: 'Ace killer', brink: 'Back from the brink', kills: 'Kill milestone', awaken: 'Awakening', shield: 'Shield of the squad' };
/** What one pilot's battle earned: [deed, times]. `kills0` is the career kill count before the battle, `fallen` the friendly aces killed in it. */
export function featsOf(u: UnitResult, kills0: number, kills1: number, fallen: number): [string, number][] {
  if (u.kia || !u.rec.part) return [];
  const out: [string, number][] = [], add = (k: string, n: number) => { if (n > 0) out.push([k, n]); };
  add('acekill', u.rec.heroKills.length);
  add('brink', u.destroyed || u.rec.minHp < RULES.brink ? 1 : 0);
  add('kills', RULES.killFeats.filter(k => kills0 < k && kills1 >= k).length);
  add('awaken', fallen);
  add('shield', (u.rec.guarded ?? 0) >= RULES.guardFeat ? 1 : 0);
  return out;
}
const featText = (f: [string, number][]) => f.map(([k, n]) => (n > 1 ? `${FEATS[k]} ×${n}` : FEATS[k])).join(', ');
function award(p: Pilot, f: [string, number][]): number { let n = 0; p.feats ??= {}; for (const [k, v] of f) { p.feats[k] = (p.feats[k] ?? 0) + v; n += v * RULES.featPoint; } return n; }
/** A third-force ace: a Legend in a Gen 3 suit with the best parts. Far better than a squad suit, and better than most aces. */
export function thirdAce(c: Campaign, r: RNG, name = ''): Hero {
  const lin = r.pick(LINEAGE_KEYS.filter(l => l !== 'fortress')), f = LINEAGES[lin], blade = lin === 'blade';
  if (!name) { name = pilotName(r); for (let i = 0; i < 8 && [...c.rivals, ...c.heroes].some(q => q.pilot.name === name); i++) name = pilotName(r); }
  const h = newHero(c, name, 5, { re: 10 + r.int(2), pi: Math.max(f.req + 3, 9 + r.int(2)), sh: blade ? 6 : 10 + r.int(2), me: blade ? 11 : 7 + r.int(2), en: 10 + r.int(2), co: 5 }, lin, '#e879f9', true);
  h.third = true; h.suit.gen = 3; Object.assign(h.suit.parts, { head: 3, gen: 3, legs: 3, w1t: 3, w2t: 3 });
  h.pilot.stats.pi = Math.min(12, Math.max(h.pilot.stats.pi, suitSpec(h.pilot, h.suit).req)); // they can fly what they are given
  warKit(c, h, r);
  return h;
}
export const KIN = ['brother', 'sister', 'son', 'daughter', 'childhood friend', 'old wingmate'];
/** A relative or friend of an ordinary enemy pilot you killed: trains for a few weeks, then flies as an enemy ace with a grudge. */
export function kinAce(c: Campaign, variant: VarKey, rel: string, name: string, killer: Hero | undefined, r: RNG): Hero {
  const lin = VAR_LINEAGE[variant] ?? 'general', f = LINEAGES[lin];
  const h = newHero(c, name, 4, { re: 5 + r.int(3), pi: Math.max(f.req, 5 + r.int(3)), sh: lin === 'blade' ? 4 : 6 + r.int(3), me: lin === 'blade' ? 8 : 4 + r.int(3), en: 5 + r.int(4), co: 3 }, lin, RIVAL_COLS[c.rivals.length % RIVAL_COLS.length], true);
  h.pilot.injured = ECON.kinWeeks + 1; // not hurt: in training (the week of the battle itself counts one down). Until it runs out they are not sent on contracts.
  if (killer) h.pilot.scars.push({ k: 'grudge', vs: killer.id, vsName: killer.pilot.name });
  h.avenges = { name: '', unit: VARIANTS[variant].name, rel, by: killer ? killer.pilot.name : '', week: c.week };
  h.history.push(`Week ${c.week}: began training after their ${rel}, an enemy ${VARIANTS[variant].name} pilot, was killed by ${killer ? killer.pilot.name : 'your army'}`);
  warKit(c, h, r);
  return h;
}
export const RELATIONS = ['brother', 'sister', 'old wingmate', 'student', 'mentor', 'childhood friend'];
/** Someone close to a dead enemy ace takes their place: same rank and frame, a few stat points better, and a grudge against the ace who made the kill. */
export function avenger(c: Campaign, dead: Hero, killer: Hero | undefined, r: RNG): Hero {
  const rel = r.pick(RELATIONS), family = rel === 'brother' || rel === 'sister', last = dead.pilot.name.split(' ').slice(1).join(' ');
  let name = pilotName(r); if (family && last) name = `${name.split(' ')[0]} ${last}`;
  for (let i = 0; i < 8 && [...c.rivals, ...c.heroes].some(q => q.pilot.name === name); i++) name = family && last ? `${pilotName(r).split(' ')[0]} ${last}` : pilotName(r);
  const dp = dead.pilot, cap = dp.rank >= 5 ? 12 : 10, st = { ...dp.stats }; for (const k of HERO_KEYS) st[k] = Math.floor(st[k]);
  const order: StatKey[] = ['re', st.me > st.sh ? 'me' : 'sh', 'pi', 'en', st.me > st.sh ? 'sh' : 'me', 'co'];
  for (let n = ECON.avengeGain, i = 0; n > 0 && i < 24; i++) { const k = order[i % order.length]; if (st[k] < cap) { st[k]++; n--; } }
  const h = newHero(c, name, Math.max(4, dp.rank), st, dead.suit.lineage, dead.third ? dead.suit.col : RIVAL_COLS[c.rivals.length % RIVAL_COLS.length], true);
  h.pilot.xp = Math.max(h.pilot.xp, dp.xp); h.suit.gen = dead.suit.gen;
  if (dead.third) h.third = true;
  if (dead.third || c.war) h.suit.parts = { ...dead.suit.parts }; // the third force looks after its own, and at a war level so does the enemy: the stats they copy already carry that level's bonus
  if (killer) h.pilot.scars.push({ k: 'grudge', vs: killer.id, vsName: killer.pilot.name });
  h.avenges = { name: dp.name, rel, by: killer ? killer.pilot.name : '', week: c.week };
  h.history.push(`Week ${c.week}: took up arms after ${dp.name} was killed by ${killer ? killer.pilot.name : 'your army'}`);
  return h;
}
function triumph(w: Hero, method: Method): string {
  const t = w.pilot.triumphs, cur = t[method] || 0;
  w.pilot.triumphCount++;
  if (cur >= 3 || (!cur && Object.keys(t).length >= 2)) return '';
  t[method] = cur + 1;
  return `${TRIUMPH_STEP[cur + 1]} ${METHOD_NAMES[method]} weapon`;
}

export function applyResult(c: Campaign, m: Mission, res: BattleResult): Report {
  const rep: Report = { title: m.name, outcome: res.outcome, why: res.why, sections: [], money: [], costs: [], net: 0, earned: 0, units: [] };
  const sec = (h: string) => { const s = { h, lines: [] as string[] }; rep.sections.push(s); return s.lines; };
  const win = res.outcome === 'win', pay = win ? Math.round(m.pay * (1 + gift(c, 'scavenger') * 0.05)) : res.outcome === 'lose' ? 0 : Math.round(m.pay * ECON.retreatFee); // Scavenger: a won contract pays more
  const army = sec('Your army'), pilots = sec('Pilots'), riv = sec('Rivals'), loot = sec('Salvage'), taken = sec('Captured');
  const roadShare = tooEasy(c, m) ? EASY_SHARE : 1; // worked out before the win record changes
  if (roadShare < 1) army.push('This contract was well below your army\'s level: Road to Ace progress was halved');
  let bounty = 0, shares = 0, repairs = 0, enemyDown = 0;
  const snap = lifeBefore(c);
  const fx = recordEffects(c); // the war record as it stood going into this battle
  const all = (id: string) => c.heroes.find(h => h.id === id) ?? c.rivals.find(h => h.id === id) ?? null;
  roll(c, r => {
    const fallen = [0, 1, 2].map(s => res.units.filter(x => x.side === s && x.type === 'hero' && x.kia).length);
    const leadFlew = !!c.lead && !c.lead.fell && res.units.some(x => x.side === 0 && (x.ref === c.lead!.id || (!c.lead!.id && x.ref === c.lead!.squad))), drillMul = leadFlew ? 1 + gift(c, 'drill') * 0.1 : 1; // Drill sergeant: squads who fly with the main character learn more
    for (const u of res.units.filter(x => x.side === 0)) {
      const killer = c.lead?.path === 'kill' && !c.lead.fell && u.ref === (c.lead.id || '\0'); // the kill path: the main character's kills pay and teach half as much again
      if (killer) { u.rec.killXP *= 1.5; u.rec.assistXP *= 1.5; }
      const early = u.withdrew && !u.pulled; // a squad its AI called back on its last suits fought its fight: full XP
      if (early) { u.rec.killXP *= 0.5; u.rec.assistXP *= 0.5; u.rec.taken *= 0.5; u.rec.part = false; } // pulled out early: half XP, no survival bonus
      enemyDown += u.rec.kills[1] + u.rec.kills[2] + u.rec.kills[3];
      const b = Math.round(bountyOf(u.rec) * (killer ? 1.5 : 1)) + (m.hunt && u.rec.heroKills.includes(m.hunt) ? Math.round(ECON.bounty[4] * (ECON.rivalHuntMul - 1)) : 0); bounty += b;
      if (u.type === 'sq') {
        const s = c.squads.find(q => q.id === u.ref); if (!s) continue;
        // Win and you hold the field: part of what the squad lost is recovered with its crews. Only suits that have to be replaced bring green pilots.
        const fell = s.suits - u.suits, back = win ? Math.floor(fell * ECON.recover) : 0, lost = fell - back, gain = (u.rec.killXP + u.rec.assistXP + (RULES.takenXP * u.rec.taken) / u.maxHp + (u.rec.part && u.suits > 0 ? ECON.surviveXP * Math.max(1, m.diff) : 0)) * drillMul;
        const before = s.rank, line: UnitLine = { kind: 'sq', name: s.name, type: VARIANTS[s.variant].name, was: s.suits, now: u.suits, back, lv0: before, lv1: before, ups: [], kills: sum(u.rec.kills), xp: Math.round(gain), notes: [] };
        rep.units!.push(line); if (early) line.notes.push('Withdrew early: half XP'); else if (u.withdrew) line.notes.push('Called back on its last suits');
        s.kills += sum(u.rec.kills); s.suits = u.suits + back;
        s.xp = Math.round((s.xp + gain) * (1 - (0.6 * lost) / 5));
        const mine = !!c.lead && !c.lead.id && c.lead.squad === s.id, fast = (mine ? quickMul(c) : 1) * (1 + 0.25 * (c.meta?.ace ?? 0)); // the main character is this squad's pilot on the Road to Ace
        if (u.suits === 0 && mine) line.keep = true; // the main character walks away from a wiped-out squad, and so does their Road to Ace
        if (u.suits === 0 && !mine) { s.starXP = 0; s.starKill = 0; } else { s.starXP += gain * roadShare * fast; s.starKill += u.rec.killXP * roadShare * fast; }
        if (s.elite && u.suits > 0) { // the commander learns from the squad's battles
          const e = s.elite; e.xp = (e.xp ?? 0) + gain; e.lvl ??= 0; e.gains ??= [];
          while (e.lvl < CMD_XP.length && e.xp >= CMD_XP[e.lvl]) {
            e.lvl++; e.co++;
            const k = allocate(s.grow, 1, SQUAD_KEYS, squadStats([...s.gains, ...e.gains]), SQUAD_STAT_CAP + 1, VAR_GROW[s.variant])[0]; e.gains.push(k);
            line.notes.push(`Cdr ${e.name} of ${s.name} reached command level ${e.lvl}: wider command, +1 ${STAT_LABEL[k]}`);
          }
        }
        // Levels: field promotions come back from the battle; the survival bonus may add one; green replacements may cost one.
        const got: StatKey[] = [...u.ups]; s.gains.push(...u.ups); s.grow = u.grow;
        const target = Math.min(sqMaxRank(c), SQUAD_RANK_XP.filter(x => s.xp >= x).length); let rank = Math.min(sqMaxRank(c), Math.max(before, u.rank));
        while (rank < target) { rank++; const ks = allocate(s.grow, SQUAD_POINTS, SQUAD_KEYS, squadStats(s.gains), sqStatCap(c), VAR_GROW[s.variant]); s.gains.push(...ks); got.push(...ks); }
        while (rank > target) { rank--; s.gains.splice(-SQUAD_POINTS); }
        s.rank = rank; s.gains.length = Math.min(s.gains.length, rank * SQUAD_POINTS);
        line.lv1 = s.rank; if (s.rank > before) line.ups = got.slice(0, (s.rank - before) * SQUAD_POINTS); else if (s.rank < before) line.notes.push('Lost a level to green replacements');
        if (s.elite && u.suits === 0) { if (u.eliteKia) { c.memorial.push(`${s.elite.name}, commander of ${s.name} — week ${c.week}`); line.notes.push(`${s.elite.name}, commander of ${s.name}, was killed`); s.elite = null; } else line.notes.push(`${s.elite.name} ejected and will lead ${s.name} again`); }
        if (u.suits > 0 && s.starXP >= PROMOTE_XP && (!s.elite || mine) && !c.pending.some(p => p.squadId === s.id)) {
          const path = mine || s.starKill / s.starXP >= 0.6 ? 'ace' : 'elite', name = mine ? c.lead!.name : pilotName(r);
          c.pending.push({ squadId: s.id, name, path, lineage: VAR_LINEAGE[s.variant], ...(mine ? { lead: true } : {}) }); pilots.push(`${name} of ${s.name} squad has earned a promotion — decide it at the base`);
        }
        continue;
      }
      const h = c.heroes.find(q => q.id === u.ref); if (!h) continue;
      const p = h.pilot, rank0 = p.rank, xp = fold(p, u, m.diff), share = Math.round(b * ECON.killShare[p.rank]); shares += share; p.earned += share;
      const line: UnitLine = { kind: 'ace', name: p.name, type: LINEAGES[h.suit.lineage].n, was: 1, now: u.destroyed ? 0 : 1, back: 0, lv0: rank0, lv1: rank0, ups: [], kills: sum(u.rec.kills), xp, hp: u.destroyed ? 0 : u.hpPct, notes: [] };
      rep.units!.unshift(line); if (u.rec.dodged) line.notes.push(`dodged ${u.rec.dodged} shots`);
      const hurt = u.injured && !giftOf(c, h, 'tough'), fix = partOf(c, h, 'light'); // what a talent changes: the main character's own, or the one a wingmate was taught
      line.out = u.kia ? 'kia' : u.destroyed ? 'destroyed' : undefined; line.hurt = hurt;
      rankUp(p, pilots, false, u.rank, u.ups, c.meta?.cap ?? 0, true); line.lv1 = p.rank; line.ups = [...u.ups];
      const ft = featsOf(u, p.kills - sum(u.rec.kills), p.kills, fallen[0] - (u.kia ? 1 : 0));
      if (ft.length) { const n = award(p, ft) + (ft.some(f => f[0] === 'brink') ? brinkPts(c, h) : 0) + huntPts(c, h) * u.rec.heroKills.length; const g = grit(p, n); p.points += n + g; pilots.push(`${p.name} earned ${n} free stat point${n > 1 ? 's' : ''}: ${featText(ft)}`); line.notes.push(`free stat points: ${n}`); }
      const value = suitSpec(p, h.suit).value;
      if (u.kia) {
        // A dead ace is not replaced: the custom suit is lost with its pilot and the Headquarters place is free again. Aces only come from squads (or, later, recruiting).
        c.memorial.push(`${p.name}, ${RANK_NAMES[p.rank]} — ${p.kills} kills — week ${c.week}`);
        c.heroes = c.heroes.filter(q => q !== h);
        pilots.push(`${p.name} was killed in action. The ${LINEAGES[h.suit.lineage].n} suit was lost with its pilot`);
        if (c.lead?.id === h.id) { c.lead.fell = c.week; c.lead.last = { lineage: h.suit.lineage, gen: h.suit.gen }; c.lead.lastPilot = { rank: p.rank, stats: { ...p.stats }, lineage: h.suit.lineage, gen: h.suit.gen, parts: { ...h.suit.parts } }; pilots.push(`${p.name} was your main character. Their story ends here`); }
        continue;
      }
      if (u.destroyed) { h.suit.repair = 2; h.suit.hpPct = 1; repairs += Math.round(value * 0.5 * fix); pilots.push(`${p.name}'s suit was ${u.crashed ? 'wrecked in a crash landing' : 'destroyed'} — rebuilt by the week after next`); }
      else { repairs += Math.round((1 - u.hpPct) * value * 0.3 * fix); h.suit.hpPct = 1; }
      if (hurt) { p.injured = 2; pilots.push(`${p.name} is injured and misses the next mission`); }
      else if (u.injured) pilots.push(`${p.name} was hurt and will fly the next mission anyway`); // the week of the battle counts one down, so 2 keeps them out of next week's mission
    }
    // Enemy aces: they grow, get hurt, die or come back changed.
    for (const u of res.units.filter(x => x.side !== 0 && x.type === 'hero')) {
      const h = c.rivals.find(q => q.id === u.ref); if (!h) continue;
      if (u.surr) { c.rivals = c.rivals.filter(q => q !== h); (c.picks ??= []).push({ kind: 'prisoner', hero: h, week: c.week }); riv.push(`${h.pilot.name} surrendered with nothing left to fight with. Decide at the base what happens to them`); continue; }
      const p = h.pilot; h.scouted = true; fold(p, u, m.diff); rankUp(p, [], true, u.rank, u.ups);
      const ft = featsOf(u, p.kills - sum(u.rec.kills), p.kills, fallen[u.side]);
      if (ft.length) { const n = award(p, ft), cap = p.rank >= 5 ? 12 : 10; for (const k of allocate(p.grow, n, HERO_KEYS, p.stats, cap, ['re', 'sh'])) p.stats[k] = Math.min(cap, Math.floor(p.stats[k]) + 1); riv.push(`${p.name} grew stronger: ${featText(ft)}`); }
      if (u.kia) {
        // The best enemy ace you faced is the one most likely to be avenged: someone close to them takes the field, better than they were and with a grudge against the killer.
        const rate = (q: Hero) => q.pilot.rank * 1e6 + q.pilot.xp, top = !c.rivals.some(q => q !== h && q.status === 'active' && rate(q) > rate(h));
        h.status = 'dead'; h.history.push(`Week ${c.week}: killed in action`); riv.push(`${p.name} is dead.`);
        const d = res.duels.find(x => x.lose === h.id && x.kind === 'destroyed'), killer = d ? c.heroes.find(q => q.id === d.win) : undefined;
        if (c.rivals.filter(q => q.status === 'active' && !q.third === !h.third).length < (h.third ? ECON.thirdMax : 6) && r.chance(Math.min(1, (ECON.avenge[top ? 1 : 0] + fx.avenge) * (killer && killer.id === c.lead?.id && c.lead.path === 'kill' ? 1.5 : 1)))) {
          const a = avenger(c, h, killer, r); c.rivals.push(a);
          riv.push(`${a.pilot.name}, the ${a.avenges!.rel} of ${p.name}, has sworn revenge on ${killer ? killer.pilot.name : 'your army'} and taken the field.`);
        }
        continue;
      }
      if (u.destroyed) {
        p.injured = 2; const d = res.duels.find(x => x.lose === h.id);
        if (!d) { const s = scar(h, null, u.lastM, 'destroyed', r); if (s) { h.last = s; h.history.push(`Week ${c.week}: shot down, ${s}`); riv.push(`${p.name} was shot down but ejected, and ${s}.`); } else riv.push(`${p.name} was shot down but ejected.`); }
      }
    }
    for (const d of res.duels) {
      const w = all(d.win), l = all(d.lose); if (!w || !l) continue;
      if (l.status === 'active' && l.pilot.id && !res.units.find(u => u.ref === l.id)?.kia) {
        const s = scar(l, w, d.method, d.kind, r);
        if (s) { l.last = s; l.history.push(`Week ${c.week}: ${d.kind === 'destroyed' ? 'shot down' : 'driven off'} by ${w.pilot.name}, ${s}`); (l.rival ? riv : pilots).push(`${l.pilot.name} ${d.kind === 'destroyed' ? 'was shot down' : 'was driven off'} by ${w.pilot.name} and ${s}.`); }
      }
      if (w.status === 'active' && !res.units.find(u => u.ref === w.id)?.kia) {
        const t = triumph(w, d.method);
        if (t) { w.last = t; w.history.push(`Week ${c.week}: beat ${l.pilot.name}, earned an ${t}`); (w.rival ? riv : pilots).push(`${w.pilot.name} beat ${l.pilot.name} with ${METHOD_NAMES[d.method]} and earned: ${t}.`); }
        w.pilot.scars = w.pilot.scars.filter(x => !(x.k === 'fear' && x.vs === l.id));
      }
    }
    // A squad that did well on the other side may produce a new named ace.
    const active = c.rivals.filter(h => h.status === 'active' && !h.third);
    const star = res.units.filter(u => u.side === 1 && u.type === 'sq' && u.suits > 0 && sum(u.rec.kills) >= 6).sort((a, b) => b.rec.killXP - a.rec.killXP)[0];
    if (star && active.length < 6 && r.chance(0.5)) {
      const lin = VAR_LINEAGE[(star.kind as VarKey)] ?? 'general', f = LINEAGES[lin];
      const h = newHero(c, pilotName(r), 4, { re: 5 + r.int(3), pi: Math.max(f.req, 5 + r.int(3)), sh: lin === 'blade' ? 4 : 6 + r.int(3), me: lin === 'blade' ? 8 : 4 + r.int(3), en: 5 + r.int(4), co: 3 }, lin, RIVAL_COLS[c.rivals.length % RIVAL_COLS.length], true);
      warKit(c, h, r); h.history.push(`Week ${c.week}: rose from the ranks after a strong showing in ${m.name}`); c.rivals.push(h);
      riv.push(`A new enemy ace has made a name: ${h.pilot.name}.`);
    }
    // The ordinary pilots you kill have people too. Now and then one of them steps forward: most train to come back as an enemy ace, some blame their own side and ask to fly for you.
    if (m.type !== 'scrap' && enemyDown > 0 && r.chance(Math.min(ECON.kinMax, ECON.kin * enemyDown) * fx.kin)) {
      const worst = res.units.filter(u => u.side === 1 && u.type === 'sq').sort((a, b) => a.suits - b.suits)[0], v = (worst?.kind ?? 'A') as VarKey, unit = VARIANTS[v].name;
      const rel = r.pick(KIN); let name = pilotName(r); for (let i = 0; i < 8 && [...c.rivals, ...c.heroes].some(q => q.pilot.name === name); i++) name = pilotName(r);
      const top = res.units.filter(u => u.side === 0 && u.type === 'hero' && sum(u.rec.kills) > 0).sort((a, b) => sum(b.rec.kills) - sum(a.rec.kills))[0], killer = top ? c.heroes.find(q => q.id === top.ref) : undefined;
      const roll3 = r.next(), tfN = c.rivals.filter(h => h.third && h.status === 'active').length;
      if (roll3 < ECON.kinThird && tfN > 0 && tfN < ECON.thirdMax) { // only once the third force exists
        const h = thirdAce(c, r, name); h.pilot.injured = ECON.kinWeeks + 1; h.avenges = { name: '', unit, rel, by: '', week: c.week }; h.history.push(`Week ${c.week}: joined the third force after their ${rel}, an enemy ${unit} pilot, was killed`); c.rivals.push(h);
        riv.push(`${name}, the ${rel} of an enemy ${unit} pilot killed in this battle, has turned against both armies and joined the third force.`);
      } else if (r.chance(Math.min(0.9, ECON.kinJoin + fx.join))) {
        c.pending.push({ squadId: '', name, path: 'ace', lineage: VAR_LINEAGE[v] ?? 'general', join: { rel, unit, week: c.week } });
        pilots.push(`${name}, the ${rel} of an enemy ${unit} pilot killed in this battle, blames their own command and asks to fly for you — decide it at the base`);
      } else if (c.rivals.filter(h => h.status === 'active' && !h.third).length < 6) {
        c.rivals.push(kinAce(c, v, rel, name, killer, r));
        riv.push(`${name}, the ${rel} of an enemy ${unit} pilot killed in this battle, has begun training as an ace to take revenge on ${killer ? killer.pilot.name : 'your army'}.`);
      }
    }
    // Salvage
    const got = (l: Loot) => {
      if (l.k === 'junk' || l.k === 'cash') return l.v;
      if (l.k === 'spare') give(c, 'spare'); else if (l.k === 'part') give(c, l.id); else { give(c, `proto_${l.lineage}`); c.protos++; }
      loot.push(`Found: ${itemName(l.k === 'spare' ? 'spare' : l.k === 'part' ? l.id : `proto_${l.lineage}`)}`); return 0;
    };
    let scrap = 0, junk = 0;
    for (const l of res.banked) { const v = got(l); if (l.k === 'cash') loot.push(`Jackpot: a sealed cache worth ${v.toLocaleString()}`); else junk += l.k === 'junk' ? 1 : 0; scrap += v; }
    if (junk) loot.push(`${junk} loads of scrap sold`);
    if (m.type === 'scrap') { c.pity = res.banked.some(l => l.k === 'part' || l.k === 'cash' || l.k === 'proto') ? 0 : c.pity + 0.005; c.scrapStreak++; if (c.scrapStreak >= 3) { c.scrapStreak = 0; c.scrapArea++; } } else c.scrapStreak = 0;
    if (win && m.type !== 'scrap') { // weapon parts from the wrecks: the shop's workshop buys them to research better versions
      const wl = Math.min(WAR.max, c.war ?? 0), salv = 1 + WAR.salvage * wl, parts: Record<string, number> = {}, drop = (w: string, n: number) => { if (!WEAPONS[w] || !(HERO_WEAPONS.includes(w) || HERO_MELEE.includes(w))) return; const lv = wresLevel(c, w); for (let i = 0; i < n; i++) { if (lv && r.chance(WRES.whole * (lv - 1) * salv)) got({ k: 'part', id: `w_${w}_${lv}` }); else parts[w] = (parts[w] ?? 0) + 1; } };
      for (const u of res.units.filter(x => x.side !== 0 && x.type === 'sq')) { const v = VARIANTS[u.kind as VarKey], lost = 5 - u.suits; if (!v) continue; for (let i = 0; i < lost; i++) if (r.chance(WRES.squad * salv)) drop(v.w[0], 1); }
      for (const u of res.units.filter(x => x.side !== 0 && x.type === 'hero' && x.destroyed)) { const h = c.rivals.find(q => q.id === u.ref); if (h) for (const w of [h.suit.parts.w1, h.suit.parts.w2, h.suit.parts.wm || 'knife']) if (w) drop(w, WRES.ace); }
      for (const [w, n] of Object.entries(parts)) { give(c, `wp_${w}`, n); loot.push(`Found: ${itemName(`wp_${w}`)} ×${n}`); }
      for (let i = Math.floor(enemyDown / 15); i > 0; i--) got({ k: 'spare' });
      for (const u of res.units.filter(x => x.side !== 0 && x.type === 'hero' && x.destroyed)) {
        const h = c.rivals.find(q => q.id === u.ref); if (!h || !r.chance(h.third ? 1 : Math.min(1, 0.5 + 0.1 * wl))) continue; // a third-force machine always leaves its weapon behind, and it is the best kind
        const best = Math.max(0, ...Object.values(h.pilot.triumphs)); got({ k: 'part', id: `w_${h.suit.parts.w1}_${Math.min(WAR.armTop[wl], (best >= 2 || h.third ? 3 : 2) + (wl >= 2 ? 1 : 0))}` }); // harder wars: their weapon comes one Mk better
      }
    }
    if (scrap) rep.money.push(['Scrap and caches', scrap]);
    c.funds += scrap; rep.net += scrap;
  });
  // Spoils of a won battle: when the enemy mothership is destroyed, every enemy squad still on the field gives up its suits; so does a broken squad that never got away.
  // Destroy every enemy suit instead and the mothership itself surrenders and is sold: the more of it is left, the more it fetches.
  let prize = 0;
  if (win && m.type !== 'scrap') {
    const got: Record<string, number> = {};
    for (const u of res.units) {
      if (u.side !== 1 || u.type !== 'sq' || u.suits <= 0 || (u.gone && !u.surr)) continue;
      if (!(u.fled || res.shipLost[1] || u.surr)) continue; // a squad that gave up with nothing left to fight with is taken too
      const k = `${u.kind}:${u.gen ?? 1}`; got[k] = (got[k] ?? 0) + u.suits;
    }
    for (const [k, n] of Object.entries(got)) { const [v, g] = k.split(':'); c.captured ??= {}; c.captured[k] = (c.captured[k] ?? 0) + n; rep.captured = (rep.captured ?? 0) + n; taken.push(`${n} ${VARIANTS[v as VarKey].name} Gen ${g} suit${n > 1 ? 's' : ''} surrendered`); }
    if (!res.shipLost[1] && res.swept && (res.shipHp?.[1] ?? -1) >= 0) { // every enemy suit is down: the mothership has nothing left to fight with
      prize = Math.round((ECON.shipPrize[clamp(m.diff, 0, 5)] * Math.max(ECON.shipFloor, res.shipHp![1])) / 100) * 100;
      if (prize) { taken.push(`With every enemy suit down, the enemy mothership surrendered at ${Math.round(res.shipHp![1] * 100)}% strength. It was sold`); rep.money.push(['Captured mothership, sold', prize]); }
    }
  }
  // The contract's own reward, shown before it was taken: funds, a rare part, or a talent for the main character to choose at the base.
  let bonus = 0;
  if (win && m.loot) {
    const lr = new RNG(m.seed ^ 0x51ab), got = sec('Reward'), cash = () => { bonus = Math.round(ECON.lootFunds[m.loot!.tier] * warMul(c)); rep.money.push(['Contract reward', bonus]); };
    if (m.loot.k === 'talent') {
      const keys = talentOffer(c, m.loot.tier, lr);
      if (keys.length) { (c.picks ??= []).push({ kind: 'talent', keys, tier: m.loot.tier }); got.push(`A talent for ${c.lead!.name}: choose one of ${keys.length} on the Missions screen`); }
      else { cash(); got.push('No talent is left to learn, so the reward was paid in funds'); }
    } else if (m.loot.k === 'part') {
      const ids = lootMks(c, m.loot.tier).map(t => lr.pick(partsOfMk(t))), g = lootGear(c, m.loot.tier), gear = g ? gearFor(c, g, lr) : '';
      if (gear) ids.push(gear);
      for (const id of ids) { give(c, id); got.push(`${itemName(id)} was added to the store`); }
    } else cash();
  }
  const sunk = res.shipLost[0] ? shipRepair(c) : 0; if (sunk) rep.money.push(['Mothership repairs', -sunk]);
  if (pay) rep.money.unshift([win ? 'Contract pay' : 'Retreat fee', pay]);
  if (bounty) rep.money.push(['Kill bounties', bounty]);
  if (shares) rep.money.push(["Pilots' kill shares", -shares]);
  if (repairs) rep.money.push(['Suit repairs', -repairs]);
  const delta = pay + bounty + prize + bonus - shares - repairs - sunk;
  c.funds = Math.max(ECON.debtFloor, c.funds + delta); rep.net += delta; // the backers absorb losses beyond the debt limit
  if (m.type !== 'scrap') c.rep = Math.max(0, c.rep + (win ? 1 : -1));
  if (m.story && win && !m.final) c.storyDone = m.story;
  // A run is a set number of contracts, then one battle that decides the war. Salvage runs count; whatever the result, the contract is spent.
  const run = (c.run ??= { done: 0, len: ECON.runLen, won: 0 });
  let finale = '';
  if (m.final) { c.over = win ? 'won' : 'lost'; c.won = win; delete c.final; finale = win ? 'The enemy army is beaten. The war is won' : 'The final battle was lost, and the war with it'; }
  else { run.done++; if (win && m.type !== 'scrap') run.won++; if (!c.over && run.done >= run.len) c.final = true; }
  c.board = c.board.filter(x => x.id !== m.id && (x.type === 'story'));
  // The war record: what this battle adds to it. Blood is what you destroyed and who you killed; Mercy is what you captured and who you let go.
  if (m.type !== 'scrap') {
    const R = (c.record ??= { blood: 0, mercy: 0, met: 0, hunted: 0 }), war = sec('War record');
    const killed = res.units.filter(u => u.side === 1 && u.type === 'hero' && u.kia && u.downBy === 0).length, blood = Math.floor(enemyDown / 10) + 3 * killed;
    const letGo = new Set(res.duels.filter(d => d.kind === 'drove' && res.units.some(u => u.side === 0 && u.ref === d.win) && res.units.some(u => u.side === 1 && u.ref === d.lose && !u.destroyed)).map(d => d.lose)).size;
    const took = rep.captured ?? 0, mercy = took + 2 * letGo;
    const tf = res.units.filter(u => u.side === 2), hunted = tf.filter(u => u.destroyed && u.downBy === 0).length;
    if (blood) { R.blood += blood; war.push(`Blood +${blood}: ${[`${enemyDown} enemy suits destroyed`, killed ? `${killed} enemy ${killed > 1 ? 'aces' : 'ace'} killed` : ''].filter(Boolean).join(', ')}`); }
    if (mercy) { R.mercy += mercy; war.push(`Mercy +${mercy}: ${[took ? `${took} enemy suits captured` : '', letGo ? `${letGo} enemy ${letGo > 1 ? 'aces' : 'ace'} driven off and left alive` : ''].filter(Boolean).join(', ')}`); }
    if (tf.length) { R.met++; war.push('The third force broke into this battle'); }
    if (c.lead?.path === 'disable' && !c.lead.fell) { const n = res.units.filter(u => u.side !== 0 && u.surr).length; if (n) { R.mercy += 2 * n; war.push(`${n} enemies gave up alive on the fuse-cutter's path: Mercy +${2 * n}`); } }
    if (hunted) { R.hunted += hunted; war.push(`You shot down ${hunted} of its aces. It will come for you more often`); }
  }
  if (c.arb) { const lines: string[] = []; arbAfter(c, m, res, rep.money, lines); rep.net += c.arb ? ARB.stipend : 0; if (lines.length) rep.sections.push({ h: 'The world', lines }); }
  // The story script: what this battle meant for the war, and the scene after it
  if (m.reasonId) use(c, m.reasonId);
  if (m.type !== 'skirmish' && m.type !== 'swarm' && !m.final) {
    const t = m.third?.length ? 'third' : m.type === 'story' ? 'assault' : m.type, result = win ? 'win' : 'lose', r = new RNG(m.seed ^ 0x0e7c), sector = missionSpot(c.seed, m.seed).sector;
    const foe = m.hunt ? c.rivals.find(h => h.id === m.hunt)?.pilot.name : undefined, name = c.lead && !c.lead.end ? c.lead.name : undefined;
    const lines = [pickLine(c, `outcome.${t}`, { result }, { sector, enemy: foe, name }, r), pickLine(c, 'debrief.aftermath', { result, type: t }, { sector, enemy: foe, name }, r)]
      .filter((x): x is { id: string; text: string } => !!x && !/\{\w+\}/.test(x.text)).map(x => x.text);
    // voices from the field: an enemy recording, the third force's chatter, a line from one of your squads' deck logs
    const ok = (x: { id: string; text: string } | null) => (x && !/\{\w+\}/.test(x.text) ? x.text : '');
    const mine = res.units.filter(u => u.side === 0 && u.type === 'sq'), sq = mine.length ? c.squads.find(q => q.id === r.pick(mine).ref)?.name : undefined;
    const voices = [r.chance(0.6) ? ok(pickLine(c, 'enemy.blackbox', { lean: leanOf(c) }, { sector }, r)) : '', m.third?.length ? ok(pickLine(c, 'enemy.thirdcomms', { lean: leanOf(c) }, { sector }, r)) : '',
      sq && r.chance(0.6) ? ok(pickLine(c, 'squad.grunts', { result }, { squad: sq }, r)) : ''].filter(Boolean);
    if (lines.length) rep.sections.unshift({ h: 'Aftermath', lines: [...lines, ...voices] });
  }
  rep.sections = rep.sections.filter(s => s.lines.length);
  rep.earned = rep.net; // what the mission itself made, before the week's running costs
  const review = fightReview(c, m, res);
  if (review) rep.sections.push({ h: 'Review the fight', lines: [...review.lines, ...(review.style ? [review.style] : [])] });
  lifeAfter(c, m, res, snap); intentTurn(c); villainAfter(c, m, res);
  endWeek(c, rep, res.units.filter(u => u.side === 0 && u.type === 'hero').map(u => u.ref));
  rep.sections.push({ h: 'The war', lines: [finale || (c.final ? `That was contract ${run.done} of ${run.len}. One battle is left: The Last Line` : `That was contract ${run.done} of ${run.len}. ${run.len - run.done} to go before the final battle`)] });
  return rep;
}

/** What an ace is paid for one mission flown. */
/** What an ace is paid for a mission flown. A main character who is a Volunteer flies for half. */
export const aceWage = (h: Hero, c?: Campaign) => Math.round(ECON.heroWage[h.pilot.rank] * (c ? partOf(c, h, 'volunteer') : 1));
/**
 * The week's bill, and the war budget the faction pays towards it: the squads' own wages. Commanders and aces are the player's own cost.
 * Aces are paid by the mission: only those in `flew` (the aces who went out this week) draw a wage. `wages` is squads and commanders, `aces` the aces' pay.
 */
export const weeklyCost = (c: Campaign, flew: string[] = []) => {
  const squads = sum(c.squads.map(s => Math.round((ECON.squadWage[s.rank] * s.suits) / 5)));
  return { wages: squads + sum(c.squads.map(s => (s.elite ? ECON.eliteWage : 0))), aces: sum(c.heroes.filter(h => flew.includes(h.id)).map(h => aceWage(h, c))), upkeep: shipUpkeep(c), budget: Math.round(squads * ECON.budget) };
};
/** Wages, upkeep, timers, a fresh board and shop. Also the safety net when the money runs out. */
export function endWeek(c: Campaign, rep?: Report, flew: string[] = []) {
  const w = weeklyCost(c, flew), lines: string[] = [];
  // Wages can only push the army a little way into debt; past that they are deferred, so mission income goes into rebuilding.
  const owed = w.wages + w.aces + w.upkeep - w.budget, before = c.funds; c.funds = Math.max(Math.min(c.funds, ECON.wageFloor), c.funds - owed);
  const paid = before - c.funds;
  if (rep) { rep.costs.push(['Wages', -w.wages]); if (w.aces) rep.costs.push(['Aces who flew this mission', -w.aces]); rep.costs.push(['Mothership upkeep', -w.upkeep]); if (w.budget) rep.costs.push(['War budget from your faction', w.budget]); if (paid < owed) rep.costs.push(['Wages deferred (in debt)', owed - paid]); rep.net -= paid; lines.push(`${rep.title}: ${rep.outcome}`); }
  else lines.push('Rested for the week');
  for (const h of [...c.heroes, ...c.rivals]) {
    if (h.pilot.injured > 0) h.pilot.injured--;
    if (h.suit.repair > 0) h.suit.repair--;
    const p = h.suit.pending;
    if (p && --p.weeks <= 0) { h.suit.lineage = p.lineage; h.suit.gen = p.gen; h.suit.pending = null; h.suit.tunedFor = h.pilot.id; lines.push(`${h.pilot.name}'s ${LINEAGES[p.lineage].n} Gen ${p.gen} suit is ready`); const off = fitFrame(c, h); takeFitNote(); if (off.length) lines.push(`${h.pilot.name}'s new frame cannot carry everything. Returned to the stores: ${off.join(', ')}`); if (c.lead?.id === h.id) tell(c, `Their suit was rebuilt as a ${LINEAGES[p.lineage].n} Gen ${p.gen}`); }
  }
  if (c.research && --c.research.weeks <= 0) { c.gens[c.research.variant] = c.research.gen; lines.push(`Research finished: every ${VARIANTS[c.research.variant].name} squad now fields Gen ${c.research.gen} suits`); c.research = null; }
  if (c.funds < 0) { give(c, 'spare', ECON.debtSpares); lines.push(`In debt: your backers sent ${ECON.debtSpares} crates of spare suit parts`); }
  if (c.funds < 0 && c.squads.filter(s => s.suits > 0).length < 4 && c.squads.length < ECON.maxSquads) roll(c, r => { const s = newSquad(c, 'A', r); c.squads.push(s); lines.push(`Out of money: your backers lent you ${s.name}, an Assault squad`); });
  c.log.push({ week: c.week, lines, net: rep ? rep.net : -paid }); if (c.log.length > 60) c.log.shift();
  { const heir = lifeWeek(c); if (heir) { lines.push(heir); rep?.sections.push({ h: 'Main character', lines: [heir, 'They inherit a version of the talents, and will earn a successor machine'] }); } }
  c.week++;
  // The third force: from this week a small group with machines far better than either army's starts breaking into battles and attacking both sides.
  if (c.week >= ECON.thirdWeek && !c.rivals.some(h => h.third)) roll(c, r => { for (let i = 0; i < ECON.thirdStart; i++) { const h = thirdAce(c, r); h.history.push(`Week ${c.week}: first seen with the third force`); c.rivals.push(h); } c.log[c.log.length - 1]?.lines.push('A third force has appeared. It says it will end the war by attacking both armies, and its machines are far better than anything in the field'); });
  genBoard(c);
}
