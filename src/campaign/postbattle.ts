// What a finished battle does to the campaign: pay, XP, ranks, scars and triumphs, rivals, salvage, the week turning over.
import { ECON, KILL_XP, LINEAGES, METHOD_NAMES, PROMOTE_XP, RANK_NAMES, RANK_POINTS, RANK_XP, RNG, SQUAD_RANK_XP, TRIUMPH_STEP, VARIANTS, clamp } from '../core/config';
import type { BattleResult, Campaign, Hero, Lineage, Loot, Method, Mission, Pilot, Profile, Rec, UnitResult, VarKey } from '../core/types';
import { genBoard } from './missions';
import { RIVAL_COLS, give, itemName, newHero, newPilot, newSquad, pilotName, roll, suitSpec } from './state';

export interface Report { title: string; outcome: BattleResult['outcome']; why: string; sections: { h: string; lines: string[] }[]; money: [string, number][]; net: number }
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const bountyOf = (rec: Rec) => sum(rec.kills.map((n, cls) => n * ECON.bounty[cls]));
const VAR_LINEAGE: Record<VarKey, Lineage> = { A: 'multilock', M: 'blade', H: 'fortress', S: 'marksman', B: 'fortress', T: 'general' };

/** Which suit lineage fits how this pilot has actually been fighting. */
export function lineageOf(p: Profile): Lineage {
  const d = p.dmg, tot = d.melee + d.rifle + d.sniper + d.artillery;
  if (p.battles < 1 || tot < 200) return 'general';
  if (d.melee / tot >= 0.5) return 'blade';
  if (d.sniper / tot >= 0.5) return 'marksman';
  if (d.artillery / tot >= 0.45 || p.taken / (p.taken + tot) > 0.5) return 'fortress';
  if (p.flank / tot >= 0.4) return 'raider';
  if (d.rifle / tot >= 0.5 && p.hits > 0 && p.weak / p.hits >= 0.2 && p.shotAt > 0 && p.dodged / p.shotAt >= 0.6) return 'multilock';
  return 'general';
}
function nextTrait(p: Pilot): string | null {
  const d = p.profile.dmg, tot = d.melee + d.rifle + d.sniper + d.artillery || 1, pr = p.profile;
  const order: [string, boolean][] = [['Hunter', pr.heroKills >= 1], ['Unkillable', pr.lowHp >= 2], ['Duelist', d.melee / tot >= 0.5], ['Marksman', d.sniper / tot >= 0.4], ['Gunner', d.rifle / tot >= 0.5],
    ['Iron nerves', pr.shotAt > 100 && pr.dodged / pr.shotAt >= 0.7], ['Survivor', true], ['Iron nerves', true], ['Gunner', true]];
  for (const [t, ok] of order) if (ok && !p.traits.includes(t)) return t;
  return null;
}
function rankUp(p: Pilot, lines: string[], auto: boolean) {
  while (p.rank < 5 && p.xp >= RANK_XP[p.rank + 1]) {
    p.rank++; p.points += RANK_POINTS[p.rank];
    if (p.rank === 4) p.path = p.killXP / Math.max(1, p.killXP + p.survXP) >= 0.6 ? 'ace' : 'elite';
    const name = p.rank === 4 ? (p.path === 'elite' ? 'Elite' : 'Ace') : RANK_NAMES[p.rank];
    let extra = '';
    if (p.rank === 2 || p.rank >= 4) { const t = nextTrait(p); if (t) { p.traits.push(t); extra = `, gained the trait ${t}`; } }
    lines.push(`${p.name} was promoted to ${name}${extra}${auto ? '' : ` (+${RANK_POINTS[p.rank]} stat points to spend)`}`);
  }
  if (auto) while (p.points > 0) { const keys = (['re', 'pi', 'sh', 'me', 'en'] as const).filter(k => p.stats[k] < 12); if (!keys.length) break; const k = keys.reduce((a, b) => (p.stats[b] > p.stats[a] ? b : a)); p.stats[k]++; p.points--; }
}
function fold(p: Pilot, u: UnitResult, diff: number) {
  const rec = u.rec, pr = p.profile, cap = p.rank >= 5 ? 12 : 10, grow = (k: 'sh' | 'me' | 're' | 'en' | 'pi', v: number) => { p.stats[k] = Math.min(cap, p.stats[k] + Math.min(0.25, v)); };
  const kill = rec.killXP + rec.assistXP, surv = (15 * rec.taken) / u.maxHp + (rec.part && !u.destroyed ? ECON.surviveXP * Math.max(1, diff) : 0);
  p.killXP += kill; p.survXP += surv; p.xp += kill + surv; p.kills += sum(rec.kills);
  for (const m of Object.keys(pr.dmg) as Method[]) pr.dmg[m] += rec.dmg[m];
  pr.flank += rec.flank; pr.total += rec.total; pr.dodged += rec.dodged; pr.shotAt += rec.shotAt; pr.taken += rec.taken; pr.weak += rec.weak; pr.hits += rec.hits; pr.battles++; pr.heroKills += rec.heroKills.length;
  if (rec.minHp < 0.2 && !u.destroyed) pr.lowHp++;
  grow('sh', (rec.dmg.rifle + rec.dmg.sniper + rec.dmg.artillery) / 4000); grow('me', rec.dmg.melee / 2500); grow('re', rec.dodged / 400); grow('en', 0.05); grow('pi', 0.05);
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
function triumph(w: Hero, method: Method): string {
  const t = w.pilot.triumphs, cur = t[method] || 0;
  w.pilot.triumphCount++;
  if (cur >= 3 || (!cur && Object.keys(t).length >= 2)) return '';
  t[method] = cur + 1;
  return `${TRIUMPH_STEP[cur + 1]} ${METHOD_NAMES[method]} weapon`;
}

export function applyResult(c: Campaign, m: Mission, res: BattleResult): Report {
  const rep: Report = { title: m.name, outcome: res.outcome, why: res.why, sections: [], money: [], net: 0 };
  const sec = (h: string) => { const s = { h, lines: [] as string[] }; rep.sections.push(s); return s.lines; };
  const win = res.outcome === 'win', pay = win ? m.pay : res.outcome === 'lose' ? 0 : Math.round(m.pay * ECON.retreatFee);
  const army = sec('Your army'), pilots = sec('Pilots'), riv = sec('Rivals'), loot = sec('Salvage');
  let bounty = 0, shares = 0, repairs = 0, enemyDown = 0;
  const all = (id: string) => c.heroes.find(h => h.id === id) ?? c.rivals.find(h => h.id === id) ?? null;
  roll(c, r => {
    for (const u of res.units.filter(x => x.side === 0)) {
      if (u.withdrew) { u.rec.killXP *= 0.5; u.rec.assistXP *= 0.5; u.rec.taken *= 0.5; u.rec.part = false; } // pulled out early: half XP, no survival bonus
      enemyDown += u.rec.kills[1] + u.rec.kills[2] + u.rec.kills[3];
      const b = bountyOf(u.rec) + (m.hunt && u.rec.heroKills.includes(m.hunt) ? Math.round(ECON.bounty[4] * (ECON.rivalHuntMul - 1)) : 0); bounty += b;
      if (u.type === 'sq') {
        const s = c.squads.find(q => q.id === u.ref); if (!s) continue;
        const lost = s.suits - u.suits, gain = u.rec.killXP + u.rec.assistXP + (15 * u.rec.taken) / u.maxHp + (u.rec.part && u.suits > 0 ? ECON.surviveXP * Math.max(1, m.diff) : 0);
        const before = s.rank; s.kills += sum(u.rec.kills); s.suits = u.suits;
        s.xp = Math.round((s.xp + gain) * (1 - (0.6 * lost) / 5));
        if (u.suits === 0) { s.starXP = 0; s.starKill = 0; } else { s.starXP += gain; s.starKill += u.rec.killXP; }
        s.rank = SQUAD_RANK_XP.filter(x => s.xp >= x).length;
        if (lost || s.rank !== before) army.push(`${s.name} (${VARIANTS[s.variant].name}): ${lost ? `lost ${lost} suit${lost > 1 ? 's' : ''}` : 'no losses'}${s.rank > before ? ', gained a chevron' : s.rank < before ? ', lost a chevron to green replacements' : ''}`);
        if (s.elite && u.suits === 0) { if (u.eliteKia) { c.memorial.push(`${s.elite.name}, commander of ${s.name} — week ${c.week}`); army.push(`${s.elite.name}, commander of ${s.name}, was killed`); s.elite = null; } else army.push(`${s.elite.name} ejected and will lead ${s.name} again`); }
        if (u.suits > 0 && s.starXP >= PROMOTE_XP && !s.elite && !c.pending.some(p => p.squadId === s.id)) {
          const path = s.starKill / s.starXP >= 0.6 ? 'ace' : 'elite', name = pilotName(r);
          c.pending.push({ squadId: s.id, name, path, lineage: VAR_LINEAGE[s.variant] }); pilots.push(`${name} of ${s.name} squad has earned a promotion — decide it at the base`);
        }
        continue;
      }
      const h = c.heroes.find(q => q.id === u.ref); if (!h) continue;
      const p = h.pilot, xp = fold(p, u, m.diff), share = Math.round(b * ECON.killShare[p.rank]); shares += share; p.earned += share;
      pilots.push(`${p.name}: +${xp} XP, ${sum(u.rec.kills)} kills${u.rec.dodged ? `, dodged ${u.rec.dodged} shots` : ''}`);
      rankUp(p, pilots, false);
      const value = suitSpec(p, h.suit).value;
      if (u.destroyed) { h.suit.repair = 1; h.suit.hpPct = 1; repairs += Math.round(value * 0.5); pilots.push(`${p.name}'s suit was ${u.crashed ? 'wrecked in a crash landing' : 'destroyed'} — rebuilt by the week after next`); }
      else { repairs += Math.round((1 - u.hpPct) * value * 0.3); h.suit.hpPct = 1; }
      if (u.kia) {
        c.memorial.push(`${p.name}, ${RANK_NAMES[p.rank]} — ${p.kills} kills — week ${c.week}`);
        h.pilot = newPilot(c, pilotName(r), 1, { re: 3, pi: 3, sh: 3, me: 3, en: 3, co: 1 }); h.pilot.path = null;
        pilots.push(`${p.name} was killed in action. ${h.pilot.name}, a recruit, takes over the suit (tuned to its old pilot: −2 attack, −2 defence)`);
      } else if (u.injured) { p.injured = 1; pilots.push(`${p.name} is injured and misses the next mission`); }
    }
    // Enemy aces: they grow, get hurt, die or come back changed.
    for (const u of res.units.filter(x => x.side === 1 && x.type === 'hero')) {
      const h = c.rivals.find(q => q.id === u.ref); if (!h) continue;
      const p = h.pilot; h.scouted = true; fold(p, u, m.diff); rankUp(p, [], true);
      if (u.kia) { h.status = 'dead'; h.history.push(`Week ${c.week}: killed in action`); riv.push(`${p.name} is dead.`); continue; }
      if (u.destroyed) {
        p.injured = 1; const d = res.duels.find(x => x.lose === h.id);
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
    const active = c.rivals.filter(h => h.status === 'active');
    const star = res.units.filter(u => u.side === 1 && u.type === 'sq' && u.suits > 0 && sum(u.rec.kills) >= 6).sort((a, b) => b.rec.killXP - a.rec.killXP)[0];
    if (star && active.length < 6 && r.chance(0.5)) {
      const lin = VAR_LINEAGE[(star.kind as VarKey)] ?? 'general', f = LINEAGES[lin];
      const h = newHero(c, pilotName(r), 4, { re: 5 + r.int(3), pi: Math.max(f.req, 5 + r.int(3)), sh: lin === 'blade' ? 4 : 6 + r.int(3), me: lin === 'blade' ? 8 : 4 + r.int(3), en: 5 + r.int(4), co: 3 }, lin, RIVAL_COLS[c.rivals.length % RIVAL_COLS.length], true);
      h.history.push(`Week ${c.week}: rose from the ranks after a strong showing in ${m.name}`); c.rivals.push(h);
      riv.push(`A new enemy ace has made a name: ${h.pilot.name}.`);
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
    if (win && m.type !== 'scrap') {
      for (let i = Math.floor(enemyDown / 15); i > 0; i--) got({ k: 'spare' });
      for (const u of res.units.filter(x => x.side === 1 && x.type === 'hero' && x.destroyed)) {
        const h = c.rivals.find(q => q.id === u.ref); if (!h || !r.chance(0.5)) continue;
        const best = Math.max(0, ...Object.values(h.pilot.triumphs)); got({ k: 'part', id: `w_${h.suit.parts.w1}_${best >= 2 ? 3 : 2}` });
      }
    }
    if (scrap) rep.money.push(['Scrap and caches', scrap]);
    c.funds += scrap; rep.net += scrap;
  });
  if (res.shipLost[0]) rep.money.push(['Mothership repairs', -ECON.shipRepair]);
  if (pay) rep.money.unshift([win ? 'Contract pay' : 'Retreat fee', pay]);
  if (bounty) rep.money.push(['Kill bounties', bounty]);
  if (shares) rep.money.push(["Pilots' kill shares", -shares]);
  if (repairs) rep.money.push(['Suit repairs', -repairs]);
  const delta = pay + bounty - shares - repairs - (res.shipLost[0] ? ECON.shipRepair : 0);
  c.funds = Math.max(ECON.debtFloor, c.funds + delta); rep.net += delta; // the backers absorb losses beyond the debt limit
  if (m.type !== 'scrap') c.rep = Math.max(0, c.rep + (win ? 1 : -1));
  if (m.story && win) { c.storyDone = m.story; if (m.story >= ECON.storyWeeks.length) c.won = true; }
  c.board = c.board.filter(x => x.id !== m.id && (x.type === 'story'));
  rep.sections = rep.sections.filter(s => s.lines.length);
  endWeek(c, rep);
  return rep;
}

export const weeklyCost = (c: Campaign) => ({
  wages: sum(c.squads.map(s => Math.round((ECON.squadWage[s.rank] * s.suits) / 5) + (s.elite ? ECON.eliteWage : 0))) + sum(c.heroes.map(h => ECON.heroWage[h.pilot.rank])), upkeep: ECON.upkeep,
});
/** Wages, upkeep, timers, a fresh board and shop. Also the safety net when the money runs out. */
export function endWeek(c: Campaign, rep?: Report) {
  const w = weeklyCost(c), lines: string[] = [];
  // Wages can only push the army a little way into debt; past that they are deferred, so mission income goes into rebuilding.
  const before = c.funds; c.funds = Math.max(Math.min(c.funds, ECON.wageFloor), c.funds - w.wages - w.upkeep);
  const paid = before - c.funds, owed = w.wages + w.upkeep;
  if (rep) { rep.money.push(['Wages', -w.wages], ['Mothership upkeep', -w.upkeep]); if (paid < owed) rep.money.push(['Wages deferred (in debt)', owed - paid]); rep.net -= paid; lines.push(`${rep.title}: ${rep.outcome}`); }
  else lines.push('Rested for the week');
  for (const h of [...c.heroes, ...c.rivals]) {
    if (h.pilot.injured > 0) h.pilot.injured--;
    if (h.suit.repair > 0) h.suit.repair--;
    const p = h.suit.pending;
    if (p && --p.weeks <= 0) { h.suit.lineage = p.lineage; h.suit.gen = p.gen; h.suit.pending = null; h.suit.tunedFor = h.pilot.id; lines.push(`${h.pilot.name}'s ${LINEAGES[p.lineage].n} Gen ${p.gen} suit is ready`); }
  }
  if (c.research && --c.research.weeks <= 0) { c.gens[c.research.variant] = c.research.gen; lines.push(`Research finished: every ${VARIANTS[c.research.variant].name} squad now fields Gen ${c.research.gen} suits`); c.research = null; }
  if (c.funds < 0) { give(c, 'spare', ECON.debtSpares); lines.push(`In debt: your backers sent ${ECON.debtSpares} crates of spare suit parts`); }
  if (c.funds < 0 && c.squads.filter(s => s.suits > 0).length < 4 && c.squads.length < ECON.maxSquads) roll(c, r => { const s = newSquad(c, 'A', r); c.squads.push(s); lines.push(`Out of money: your backers lent you ${s.name}, an Assault squad`); });
  c.log.push({ week: c.week, lines, net: rep ? rep.net : -paid }); if (c.log.length > 60) c.log.shift();
  c.week++;
  genBoard(c);
}
