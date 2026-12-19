// The Arbiters: the playable third side. A few aces in suits ahead of their time, no squads, a fast stealth carrier,
// fighting both blocs. Each contract offers one main-story intervention and side missions against one bloc or both.
// What you hit moves the world balance; how you fight moves hostility. Together they pick the ending.
import { FACTIONS, GEN_MAX, LINEAGES, RNG, shipSpecOf } from '../core/config';
import type { BattleResult, Campaign, Hero, Lineage, Mission, MType, Side } from '../core/types';
import { genCeil, newHero, nid, pilotName, warMul } from './state';
import { contractPay, enemySquads } from './missions';
import { fullLead, tell, voice } from './life';
import { leanOf, pickLine, storyOf } from '../story/deck';
import { missionSpot } from '../ui/screens';

export const ARB = {
  aces: 3, stipend: 8000, swing: 15, flagSwing: 25, settle: 0.6, hostShip: 8, hostAce: 3, hostCalm: 2, coalAt: 40, hegemonyAt: 25,
  recruitEvery: 3, mainPay: 0.7, hq: 8, aceStats: 9, armies: 1.3,
};
export type Target = 'A' | 'B' | 'both';
export type Branch = 'ceasefire' | 'hegemony' | 'coalition';
export const isArb = (c: Campaign) => !!c.arb;
/** The two blocs: A is the first army (side 1 in battle), B the second. */
export const blocs = (c: Campaign) => ({ A: storyOf(c).foe || FACTIONS[0].n, B: FACTIONS[1].n });

/** Start an Arbiters campaign: no squads, three aces a generation or two ahead, the main character already one of them. */
export function arbStart(c: Campaign, name: string, nature: string, talents: Record<string, number> | string, type: number, heir: { name: string; life: number } | undefined, add: (c: Campaign, k: string) => void) {
  const r = new RNG(c.seed ^ 0xa4b1);
  c.arb = { balance: 0, hostility: 0, main: 0 };
  c.squads = []; c.hq = ARB.hq; c.rivals = c.rivals.filter(h => h.third);
  const gen = Math.min(GEN_MAX, genCeil(c));
  const lins: Lineage[] = ['general', 'blade', 'marksman'];
  for (let i = 0; i < ARB.aces; i++) {
    const lin = lins[i], f = LINEAGES[lin], s = ARB.aceStats;
    const h = newHero(c, i ? pilotName(r) : name.trim().slice(0, 24) || 'Rookie', 4, { re: s + r.int(2), pi: Math.max(f.req + 2, s), sh: lin === 'blade' ? s - 2 : s + 1, me: lin === 'blade' ? s + 1 : s - 2, en: s, co: 5 }, lin, '#e2e8f0', false);
    h.suit.gen = gen; Object.assign(h.suit.parts, { head: 2, gen: 3, legs: 2 });
    c.heroes.push(h);
  }
  const me = c.heroes[0];
  c.lead = { origin: 'A', type, id: me.id, name: me.pilot.name, since: c.week, nature, talents: {}, bonds: {}, story: [], n: { missions: 0, kills: 0, downs: 0, saved: 0, lost: 0 }, life: heir ? heir.life + 1 : 1, heirOf: heir?.name };
  for (const k of typeof talents === 'string' ? [talents] : Object.keys(talents)) add(c, k);
  if (heir) tell(c, `Took up the fight after ${heir.name}`);
  tell(c, `Flies for ${storyOf(c).ours || 'the Arbiters'}, already an Ace in a Gen ${gen} suit`);
  const st = storyOf(c); st.ours ||= 'Arbiters';
  st.open = pickLine(c, 'arbiter.open', {}, {}, r)?.text ?? st.open;
}

/** The stronger bloc, by the balance (+ = B has gained, − = A has). */
const stronger = (c: Campaign): Target => ((c.arb?.balance ?? 0) >= 0 ? 'B' : 'A');
const OBJS: NonNullable<Mission['three']>['obj']['k'][] = ['quota', 'pacify', 'flagship', 'quota', 'pacify', 'clear'];
const tagOf = (t: Target | 'coalition' | 'superpower') => (t === 'A' ? 'accord' : t === 'B' ? 'league' : t);

type Objective = NonNullable<Mission['three']>['obj'];
function objFor(k: Objective['k'], diff: number, target: Target): Objective {
  return k === 'quota' ? { k, n: 6 + 2 * diff } : k === 'pacify' ? { k, n: 1 + diff } : k === 'flagship' ? { k, target: (target === 'B' ? 2 : 1) as Side } : { k };
}
export function objText(c: Campaign, o: Objective): string {
  const { A, B } = blocs(c);
  return o.k === 'quota' ? `Destroy ${o.n} enemy suits, from either army, then the battle is won.` : o.k === 'pacify' ? `Disarm ${o.n} enemy units: break their weapons or make them give up.` : o.k === 'flagship' ? `Sink the mothership of the ${o.target === 2 ? B : A}.` : 'Clear the field of every enemy unit.';
}

/** The Arbiters' board: one main-story intervention, then strikes against each bloc and a sabotage of both. */
export function arbBoard(c: Campaign, r: RNG, mission: (c: Campaign, r: RNG, type: MType, diff: number) => Mission, branchOf = branch) {
  const A = c.arb!, war = c.war ?? 0, done = c.run?.done ?? 0, base = Math.min(5, 3 + Math.floor(done / 3));
  const three = (m: Mission, o: Objective, target: Target | 'coalition' | 'superpower', coalition = false) => {
    const second = enemySquads(r, m.diff, c.week, ARB.armies, war); m.squads = enemySquads(r, m.diff, c.week, ARB.armies, war); // bigger armies: they last long enough for you to do the job
    m.three = { obj: o, coalition, squads: second }; m.pay = Math.round(contractPay('assault', [...m.squads, ...second]) * ARB.mainPay * warMul(c)); m.desc = objText(c, o); m.arbT = target;
    return m;
  };
  if (c.final) {
    const b = branchOf(c), m = mission(c, r, 'story', 5); m.final = true; m.intel = 2; m.third = undefined; m.arbEnd = b;
    if (b === 'hegemony') { const t = stronger(c); m.squads = enemySquads(r, 5, c.week, 1.4, war); m.arbT = 'superpower'; m.name = 'The Last Line'; m.desc = `The ${t === 'A' ? blocs(c).A : blocs(c).B} grew too strong and has turned its whole army on you. Break it.`; }
    else three(m, b === 'coalition' ? { k: 'clear' } : { k: 'pacify', n: 6 }, b === 'coalition' ? 'coalition' : 'both', b === 'coalition');
    m.name = 'The Last Line'; c.board = [m]; return;
  }
  const k = OBJS[done % OBJS.length], coal = A.hostility >= ARB.coalAt;
  const main = three(mission(c, r, 'assault', base), objFor(k, base, stronger(c)), coal ? 'coalition' : k === 'flagship' ? stronger(c) : 'both', coal);
  main.arbMain = true; main.name = `Intervention: ${main.name.replace(/^Operation /, '')}`; main.story = undefined;
  const hit = (t: Target) => { const m = mission(c, r, r.pick<MType>(['assault', 'assault', 'capture', 'hold']), Math.max(1, base - 1)); m.arbT = t; m.name = `${t === 'A' ? 'Strike' : 'Raid'}: ${m.name.replace(/^Operation /, '')}`; return m; };
  const sab = three(mission(c, r, 'assault', Math.max(1, base - 1)), { k: 'quota', n: 4 + 2 * Math.max(1, base - 1) }, 'both');
  sab.name = `Sabotage: ${sab.name.replace(/^Operation /, '')}`;
  c.board = [main, hit('A'), hit('B'), sab];
  for (const m of c.board) { m.third = undefined; m.rivals = m.rivals.filter(id => !c.rivals.find(h => h.id === id)?.third); }
}
/** Which ending the final battle is: both blocs united against you, one bloc too strong, or a forced ceasefire. */
export function branch(c: Campaign): Branch {
  const A = c.arb!; return A.hostility >= ARB.coalAt ? 'coalition' : Math.abs(A.balance) > ARB.hegemonyAt ? 'hegemony' : 'ceasefire';
}
/** The Arbiters' reason for a battle, from arbiter.why (by objective and target); other battles keep the usual reasons. */
export function arbReason(c: Campaign, m: Mission, sector: string) {
  if (!m.three || !m.arbT) return null;
  return pickLine(c, 'arbiter.why', { obj: m.three.obj.k, target: tagOf(m.arbT) }, { sector }, new RNG(m.seed ^ 0xa7b), { mark: false });
}

/** After an Arbiters battle: the balance, hostility, backers' stipend, a recruit now and then, chatter and the ending. */
export function arbAfter(c: Campaign, m: Mission, res: BattleResult, money: [string, number][], lines: string[]) {
  const A = c.arb; if (!A) return;
  for (const h of c.heroes) { h.pilot.injured = 0; h.suit.repair = 0; } // the backers' yards rebuild a suit and patch up a pilot between contracts
  const win = res.outcome === 'win', { A: a, B: b } = blocs(c), was = A.balance;
  c.funds += ARB.stipend; money.push(["Backers' stipend", ARB.stipend]);
  if (win) {
    if (m.arbT === 'A') A.balance += ARB.swing; else if (m.arbT === 'B') A.balance -= ARB.swing; else A.balance = Math.round(A.balance * ARB.settle);
    if (res.shipLost[1] && m.three) A.balance += ARB.flagSwing - ARB.swing; // sinking the first bloc's ship lifts the second
  }
  const sunk = (res.shipLost[1] ? 1 : 0) + (res.units.some(u => u.side === 2) && res.obj?.k === 'flagship' && res.obj.done && m.three?.obj.target === 2 ? 1 : 0);
  const aces = res.units.filter(u => u.side !== 0 && u.type === 'hero' && u.kia).length, calm = res.units.filter(u => u.side !== 0 && u.surr).length;
  A.hostility = Math.max(0, A.hostility + sunk * ARB.hostShip + aces * ARB.hostAce - calm * ARB.hostCalm);
  A.balance = Math.max(-100, Math.min(100, A.balance));
  if (A.balance !== was) lines.push(`World balance: ${A.balance > 0 ? `${b} ahead by ${A.balance}` : A.balance < 0 ? `${a} ahead by ${-A.balance}` : 'even'}`);
  lines.push(`Hostility towards you: ${A.hostility}${A.hostility >= ARB.coalAt ? '. Both blocs are now working together against you' : ''}`);
  const r = new RNG(m.seed ^ 0xc0ff);
  if (r.chance(0.5)) { const p = pickLine(c, 'arbiter.comms', { lean: leanOf(c) === 'neutral' ? 'any' : leanOf(c) }, { sector: missionSpot(c.seed, m.seed).sector }, r); if (p) lines.push(p.text); }
  if (win && m.arbMain) {
    A.main++;
    if (A.main % ARB.recruitEvery === 0) { const h = recruit(c, r); lines.push(`${h.pilot.name} left their bloc and now flies for ${storyOf(c).ours}`); tell(c, `${h.pilot.name} defected and joined the strike team`); }
  }
  if (m.final && m.arbEnd) { const L = fullLead(c); if (L && !L.fell) voice(c, 'arbiter.ending', {}, { branch: m.arbEnd }); else { const p = pickLine(c, 'arbiter.ending', { branch: m.arbEnd }, { name: L?.name }, r); if (p) lines.push(p.text); } }
}
/** A pilot who has seen enough of their own side's war: an ace in a suit one generation behind yours. */
function recruit(c: Campaign, r: RNG): Hero {
  const lins: Lineage[] = ['general', 'blade', 'marksman', 'raider', 'multilock', 'fortress'], lin = r.pick(lins), f = LINEAGES[lin], s = ARB.aceStats - 1;
  const h = newHero(c, pilotName(r), 4, { re: s, pi: Math.max(f.req + 1, s), sh: s, me: s - 1, en: s, co: 4 }, lin, '#e2e8f0', false);
  h.suit.gen = Math.max(2, Math.min(GEN_MAX, genCeil(c)) - 1); Object.assign(h.suit.parts, { head: 2, gen: 2, legs: 2 });
  h.history.push(`Week ${c.week}: defected to the Arbiters`); c.heroes.push(h); void nid;
  return h;
}
/** The stealth carrier: faster and with more hangar room, but a lighter hull. */
export const stealthShip = (lv: Record<string, number>) => shipSpecOf({ hull: Math.max(1, (lv.hull ?? 1) - 1), guns: lv.guns ?? 1, beam: lv.beam ?? 0, engine: Math.min(3, (lv.engine ?? 1) + 1), hangar: Math.min(3, (lv.hangar ?? 1) + 1) });
