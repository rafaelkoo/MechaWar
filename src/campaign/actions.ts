// Everything the player can do at the base: buy, refit, promote. Each action returns '' or the reason it was refused.
import { mkName, TIER_MAX, TRAIT_ROLL, traitCount, HERO_MELEE, SQ_GEN_MAX, BACKPACKS, ECON, GEN, HERO_WEAPONS, LINEAGES, STAT_KEYS, VARIANTS, WEAPONS, GEN_MAX, SHIP_PARTS, type ShipKey } from '../core/config';
import { NATURES, Nature, leadPromoted, tell, voice } from './life';
import type { Campaign, Hero, Lineage, Promotion, Squad, Stats, VarKey } from '../core/types';
import { sqTop, gearGen, genCeil, statCap, DEFAULT_WEAPONS, FACTION_COLS, give, has, itemName, itemPrice, newHero, newSquad, roll, suitSpec, suitTraits, startShip } from './state';

const pay = (c: Campaign, n: number) => (c.funds >= n ? ((c.funds -= n), '') : `Not enough funds (needs ${n.toLocaleString()})`);
export const refillCost = (s: Squad, gen = 1) => Math.round((5 - s.suits) * (VARIANTS[s.variant].price / 5) * (1 + ECON.genRefill * (gen - 1)));
export function refill(c: Campaign, s: Squad): string {
  while (s.suits < 5 && has(c, 'spare')) { give(c, 'spare', -1); s.suits++; }
  if (s.suits >= 5) return '';
  // Replacement suits can be bought on the backers' credit, down to the debt limit, so a beaten army can get back on its feet.
  const cost = refillCost(s, c.gens[s.variant]); if (c.funds - cost < ECON.debtFloor) return `Not enough funds or credit (needs ${cost.toLocaleString()}, credit limit ${(-ECON.debtFloor).toLocaleString()})`;
  c.funds -= cost; s.suits = 5; return '';
}
export function buySquad(c: Campaign, v: VarKey): string {
  if (c.squads.length >= ECON.maxSquads) return `An army can field ${ECON.maxSquads} squads at most`;
  const e = pay(c, VARIANTS[v].price); if (!e) roll(c, r => c.squads.push(newSquad(c, v, r))); return e;
}
export function disband(c: Campaign, id: string): string {
  if (c.lead && !c.lead.id && c.lead.squad === id) return `${c.lead.name}, your main character, flies in this squad. It cannot be disbanded`;
  c.squads = c.squads.filter(s => s.id !== id); c.pending = c.pending.filter(p => p.squadId !== id); return '';
}
export function buyItem(c: Campaign, id: string): string { const e = pay(c, itemPrice(id)); if (!e) { give(c, id); c.shop = c.shop.filter(s => s.id !== id); } return e; }
export function sellItem(c: Campaign, id: string) { if (has(c, id)) { give(c, id, -1); c.funds += Math.round(itemPrice(id) * ECON.sell); } }
export function startResearch(c: Campaign, v: VarKey): string {
  const gen = c.gens[v] + 1;
  if (gen > sqTop(c)) return sqTop(c) < SQ_GEN_MAX ? `That line is at Gen ${sqTop(c)}, the highest your factories can build. The Mass-production line upgrade between runs opens more.` : `That line is already at Gen ${SQ_GEN_MAX}`;
  if (c.research) return `The labs are busy with ${VARIANTS[c.research.variant].name} Gen ${c.research.gen}`;
  const e = pay(c, ECON.researchCost[gen]); if (!e) c.research = { variant: v, gen, weeks: ECON.researchWeeks[gen] }; return e;
}
export const hqCost = (c: Campaign) => ECON.hqCost * (c.hq - 1);
export function upgradeHQ(c: Campaign): string { if (c.hq >= ECON.hqMax) return 'Headquarters is at its top level'; const e = pay(c, hqCost(c)); if (!e) c.hq++; return e; }
export const flagships = (c: Campaign) => c.heroes.filter(h => h.suit.gen >= 3 || (h.suit.pending?.gen ?? 0) >= 3).length;

/* ---------- hangar ---------- */
export type Slot = 'head' | 'gen' | 'legs' | 'bp' | 'w1' | 'w2' | 'wm';
const key = (slot: Slot, v: string) => (!v ? '' : slot === 'bp' ? `bp_${v}` : slot === 'w1' || slot === 'w2' || slot === 'wm' ? (v.endsWith(':1') ? '' : `w_${v.replace(':', '_')}`) : v === '1' ? '' : `${slot}${v}`);
const cur = (h: Hero, slot: Slot) => { const p = h.suit.parts; return slot === 'wm' ? `${p.wm || 'knife'}:${p.wmt ?? 1}` : slot === 'w1' ? `${p.w1}:${p.w1t}` : slot === 'w2' ? (p.w2 ? `${p.w2}:${p.w2t}` : '') : slot === 'bp' ? p.bp : String(p[slot]); };
function put(h: Hero, slot: Slot, v: string) {
  const p = h.suit.parts;
  if (slot === 'wm') { const [id, t] = v ? v.split(':') : ['knife', '1']; p.wm = id; p.wmt = +t; }
  else if (slot === 'w1' || slot === 'w2') { const [id, t] = v ? v.split(':') : ['', '1']; if (slot === 'w1') { p.w1 = id; p.w1t = +t; } else { p.w2 = id; p.w2t = +t; } }
  else if (slot === 'bp') p.bp = v; else p[slot] = +v;
}
export function setPart(c: Campaign, h: Hero, slot: Slot, v: string): string {
  const old = cur(h, slot); if (old === v) return '';
  if (slot === 'w1' && !v) return 'A suit needs a main weapon';
  const need = gearGen(v); if (need > h.suit.gen) return `That needs a Gen ${need} suit. This one is Gen ${h.suit.gen}.`;
  const k = key(slot, v); if (k && !has(c, k)) return `You do not own ${itemName(k)}`;
  const why = twoBlock(h, slot, v); if (why) return why;
  put(h, slot, v);
  const freed = slot !== 'w2' && handTied(h) && h.suit.parts.w2 ? cur(h, 'w2') : ''; // a two-handed weapon in the main hand leaves no hand for a second weapon
  if (freed) put(h, 'w2', '');
  const s = suitSpec(h.pilot, h.suit);
  if (!s.ok) { put(h, slot, old); if (freed) put(h, 'w2', freed); return s.weight > s.wl ? `Too heavy for this frame (${s.weight}/${s.wl})` : `Not enough generator output (${s.energy}/${s.budget})`; }
  if (k) give(c, k, -1); const ok = key(slot, old); if (ok) give(c, ok);
  const fk = freed ? key('w2', freed) : ''; if (fk) give(c, fk);
  return '';
}
const isTwo = (v: string) => !!v && !!WEAPONS[v.split(':')[0]]?.two;
/** The main hand holds a two-handed weapon and nothing gives a free hand: the second-weapon slot is closed. */
export const handTied = (h: Hero) => !!WEAPONS[h.suit.parts.w1]?.two && !suitTraits(h.pilot, h.suit).includes('grip');
/** Why this weapon cannot go in this slot because of two-handed weapons, or ''. One two-handed weapon a suit. */
export function twoBlock(h: Hero, slot: Slot, v: string): string {
  if (slot === 'w2' && v && handTied(h)) return `The main weapon (${WEAPONS[h.suit.parts.w1].n}) takes both hands`;
  if ((slot === 'w1' || slot === 'w2' || slot === 'wm') && isTwo(v)) { const other = (['w1', 'w2', 'wm'] as Slot[]).find(q => q !== slot && isTwo(cur(h, q))); if (other) return `Only one two-handed weapon a suit: ${WEAPONS[cur(h, other).split(':')[0]].n} is already fitted`; }
  return '';
}
/** Choices for a slot: what is fitted, the free standard issue, and anything owned. */
export function partOptions(c: Campaign, h: Hero, slot: Slot): { v: string; label: string }[] {
  const now = cur(h, slot), out: { v: string; label: string }[] = [], add = (v: string, label: string) => { const k = key(slot, v), need = gearGen(v); if (!k && need > h.suit.gen && v !== now) return; if (v !== now && twoBlock(h, slot, v)) return; if (v === now || !k || has(c, k)) out.push({ v, label: label + (k && v !== now ? ` (${c.inv[k]} owned)` : '') + (need > h.suit.gen ? ` (needs Gen ${need})` : '') }); };
  if (slot === 'bp') { add('', 'None'); for (const b of Object.keys(BACKPACKS)) add(b, BACKPACKS[b].n); }
  else if (slot === 'wm') { for (const w of HERO_MELEE) for (let t = 1; t <= TIER_MAX; t++) add(`${w}:${t}`, `${WEAPONS[w].n}${t > 1 ? ' ' + mkName(t) : ''}`); }
  else if (slot === 'w1' || slot === 'w2') { if (slot === 'w2') add('', 'None'); for (const w of HERO_WEAPONS) for (let t = 1; t <= TIER_MAX; t++) add(`${w}:${t}`, `${WEAPONS[w].n}${t > 1 ? ' ' + mkName(t) : ''}`); }
  else for (let t = 1; t <= TIER_MAX; t++) add(String(t), `${{ head: 'Sensor head', gen: 'Generator', legs: 'Thruster legs' }[slot]} ${mkName(t)}`);
  return out;
}
/** What the last rebuild had to take off, for the screen to show once. */
let fitNote = '';
export const takeFitNote = () => { const s = fitNote; fitNote = ''; return s; };
/**
 * After a frame change the suit keeps everything that was fitted. Only what the new frame cannot carry or power comes off,
 * most optional first, and goes back to the stores. Returns the names of what came off.
 */
export function fitFrame(c: Campaign, h: Hero): string[] {
  const off: string[] = [], std = DEFAULT_WEAPONS[h.suit.lineage][0], fits = () => suitSpec(h.pilot, h.suit).ok;
  const steps: [Slot, string][] = [['bp', ''], ['wm', 'knife:1'], ['w2', ''], ['w1', `${std}:1`], ['head', '1'], ['legs', '1']];
  for (const [slot, to] of steps) {
    if (fits()) break;
    const old = cur(h, slot); if (old === to) continue;
    const k = key(slot, old); if (k) give(c, k);
    off.push(k ? itemName(k) : slot === 'bp' ? BACKPACKS[old].n : slot === 'w1' || slot === 'w2' ? WEAPONS[old.split(':')[0]].n : slot);
    put(h, slot, to);
  }
  if (off.length) fitNote = `The new frame cannot carry everything. Returned to the stores: ${off.join(', ')}`;
  return off;
}
function reframe(c: Campaign, h: Hero, lineage: Lineage, gen: number) {
  h.suit.lineage = lineage; h.suit.gen = gen; h.suit.tunedFor = h.pilot.id;
  fitFrame(c, h);
}
export const REFIT_COST = 8000, RETUNE_COST = 3000;
export function refit(c: Campaign, h: Hero, lineage: Lineage): string { const e = pay(c, REFIT_COST); if (!e) reframe(c, h, lineage, h.suit.gen); return e; }
/** Past Gen 3: a flagship can be rebuilt a generation further, as far as was unlocked between runs. Paid at once; what is fitted stays on. */
export function upgradeGen(c: Campaign, h: Hero): string {
  if (h.suit.gen < 3 || h.suit.pending) return 'Only a finished flagship suit can be taken further';
  if (h.suit.gen >= genCeil(c)) return `Gen ${h.suit.gen} is as far as your workshops can go`;
  const e = pay(c, ECON.genUp[h.suit.gen + 1]); if (!e) { h.suit.gen++; h.history.push(`Week ${c.week}: suit rebuilt as Gen ${h.suit.gen}`); if (c.lead?.id === h.id) tell(c, `Their suit was rebuilt as Gen ${h.suit.gen}`); } return e;
}
/** Older saves could hold more than one two-handed weapon, or a second weapon beside a two-handed main one: take the extras off, back to the stores. */
export function fixHands(c: Campaign): void {
  for (const h of c.heroes) {
    if (handTied(h) && h.suit.parts.w2) { const k = key('w2', cur(h, 'w2')); if (k) give(c, k); put(h, 'w2', ''); }
    if (isTwo(cur(h, 'wm')) && (isTwo(cur(h, 'w1')) || isTwo(cur(h, 'w2')))) { const k = key('wm', cur(h, 'wm')); if (k) give(c, k); put(h, 'wm', ''); }
    if (isTwo(cur(h, 'w1')) && isTwo(cur(h, 'w2'))) { const k = key('w2', cur(h, 'w2')); if (k) give(c, k); put(h, 'w2', ''); }
  }
}
/** A surrendered enemy ace: talk them into joining (they fly their own suit for you), let them go, or hand them over. Mercy only for what you choose, not for the surrender. */
export function prisoner(c: Campaign, idx: number, how: 'join' | 'free' | 'hand'): string {
  const p = c.picks?.[idx]; if (!p || p.kind !== 'prisoner') return 'No prisoner to decide on';
  const h = p.hero, R = (c.record ??= { blood: 0, mercy: 0, met: 0, hunted: 0 }), name = h.pilot.name;
  c.picks!.splice(idx, 1);
  if (how === 'join') { h.third = false; delete h.avenges; h.suit.col = FACTION_COLS[c.faction] ?? h.suit.col; h.suit.repair = 0; h.pilot.injured = 0; h.history.push(`Week ${c.week}: surrendered and joined your army`); c.heroes.push(h); R.mercy += 3; tell(c, `Talked ${name} into joining after they surrendered`); }
  else {
    for (const [w, t] of [[h.suit.parts.w1, h.suit.parts.w1t], [h.suit.parts.w2, h.suit.parts.w2t]] as [string, number][]) if (w && t > 1) give(c, `w_${w}_${t}`); // their weapons stay with you
    if (how === 'free') { R.mercy += 2; h.pilot.injured = 3; h.history.push(`Week ${c.week}: surrendered and was let go`); c.rivals.push(h); tell(c, `Let ${name} go after they surrendered`); }
    else tell(c, `Handed ${name} over after they surrendered`);
  }
  voice(c, 'life.prisoner', { enemy: name }, { choice: how === 'join' ? 'recruit' : how === 'free' ? 'release' : 'handover' });
  return '';
}
/** Gen 8+: draw the suit's traits again, for money, once a week (once after each mission). */
export function rollTraits(c: Campaign, h: Hero): string {
  const n = traitCount(h.suit.gen); if (!n) return 'Only Gen 8 and later suits have traits of their own';
  if (h.suit.traitWeek === c.week) return 'Already drawn again this week: once after each mission';
  const e = pay(c, TRAIT_ROLL * n); if (e) return e;
  const old = [...suitTraits(h.pilot, h.suit)]; roll(c, r => suitTraits(h.pilot, h.suit, r)); h.suit.traitWeek = c.week;
  if (handTied(h) && h.suit.parts.w2 && old.includes('grip')) { const k = key('w2', cur(h, 'w2')); if (k) give(c, k); put(h, 'w2', ''); } // the grip is gone: the second weapon comes off
  fitFrame(c, h);
  return '';
}
/** A flagship suit can be rebuilt in any other style. What was fitted stays on where the new frame can carry it. */
export function restyle(c: Campaign, h: Hero, lineage: Lineage): string {
  if (h.suit.gen < 3 || h.suit.pending) return 'Only a finished flagship suit can change its style';
  if (h.suit.lineage === lineage) return 'The suit is already built in that style';
  const e = pay(c, ECON.restyle); if (!e) { reframe(c, h, lineage, h.suit.gen); h.history.push(`Week ${c.week}: flagship rebuilt as a ${LINEAGES[lineage].n} frame`); if (c.lead?.id === h.id) tell(c, `Their flagship was rebuilt as a ${LINEAGES[lineage].n} frame`); } return e;
}
export function retune(c: Campaign, h: Hero): string { const e = pay(c, RETUNE_COST); if (!e) h.suit.tunedFor = h.pilot.id; return e; }
export const gen2Ready = (h: Hero) => h.suit.gen === 1 && !h.suit.pending && (h.pilot.rank >= 5 || h.pilot.triumphCount >= 3);
export function upgradeGen2(c: Campaign, h: Hero, lineage: Lineage, proto: boolean): string {
  if (h.suit.gen !== 1) return 'This suit is already past Gen 1';
  if (proto) { if (!has(c, `proto_${lineage}`)) return 'No such prototype frame'; give(c, `proto_${lineage}`, -1); }
  else { if (!gen2Ready(h)) return 'The pilot must be a Legend or have 3 triumphs'; const e = pay(c, ECON.gen2); if (e) return e; }
  reframe(c, h, lineage, 2); if (c.lead?.id === h.id) tell(c, `Their suit was rebuilt as a ${LINEAGES[lineage].n} Gen 2`); return '';
}
export function buyBlueprint(c: Campaign): string { if (!c.bpOffer) return 'No blueprint on offer'; const e = pay(c, ECON.blueprint); if (!e) { c.blueprints.push(c.bpOffer); c.bpOffer = null; } return e; }
export function buildGen3(c: Campaign, h: Hero, lineage: Lineage): string {
  if (!c.blueprints.includes(lineage)) return 'You do not own that blueprint';
  if (h.suit.gen >= 3 || h.suit.pending) return 'This pilot already has a flagship suit or one on order';
  const e = pay(c, ECON.gen3); if (!e) h.suit.pending = { lineage, gen: 3, weeks: ECON.gen3Weeks }; return e;
}
export function spendPoint(h: Hero, k: keyof Stats, c?: Campaign): string {
  if (h.pilot.points <= 0) return 'No stat points left';
  if (h.pilot.stats[k] >= statCap(h.pilot, c)) return 'That stat is at its limit';
  h.pilot.stats[k] = Math.floor(h.pilot.stats[k]) + 1; h.pilot.points--; return '';
}
export { STAT_KEYS, GEN, LINEAGES };

/* ---------- promotions out of the squads ---------- */
const ACE_STATS: Record<Lineage, Stats> = {
  general: { re: 6, pi: 6, sh: 6, me: 5, en: 6, co: 3 }, blade: { re: 6, pi: 7, sh: 4, me: 8, en: 6, co: 3 }, marksman: { re: 5, pi: 6, sh: 8, me: 4, en: 6, co: 3 },
  raider: { re: 7, pi: 7, sh: 6, me: 5, en: 5, co: 3 }, fortress: { re: 5, pi: 4, sh: 6, me: 5, en: 8, co: 4 }, multilock: { re: 7, pi: 6, sh: 7, me: 4, en: 6, co: 3 },
};
export const NEW_SUIT_COST = GEN[1].value;
/** Name the main character: one ace, once. They cannot be killed before the final battle. */
export function setLead(c: Campaign, h: Hero, nature = 'ice'): string {
  if (c.lead) return c.lead.fell ? `${c.lead.name} was your main character. Their story is over` : `${c.lead.name} is already your main character`;
  c.lead = { id: h.id, name: h.pilot.name, since: c.week, nature: NATURES[nature as Nature] ? nature : 'ice', bonds: {}, story: [], n: { missions: 0, kills: h.pilot.kills, downs: 0, saved: 0, lost: 0 } };
  h.history.push(`Week ${c.week}: named the army's main character`); tell(c, `Named the army's main character, already an Ace with ${h.pilot.kills} kills`); return '';
}
/** The squad a newcomer would command: the best one that has no commander yet. */
export const joinSquad = (c: Campaign) => c.squads.filter(q => !q.elite && q.suits > 0).sort((a, b) => b.rank - a.rank || b.xp - a.xp)[0];
/** Someone from the other side asks to fly for you: a custom suit (an Ace), command of a squad, or turned away. */
function join(c: Campaign, p: Promotion, choice: string): string {
  const done = () => { c.pending = c.pending.filter(x => x !== p); return ''; }, j = p.join!;
  const story = `Week ${c.week}: came over from the enemy after their ${j.rel}, an enemy ${j.unit} pilot, was killed in week ${j.week}`;
  if (choice === 'stay') return done();
  const kept = () => { (c.record ??= { blood: 0, mercy: 0, met: 0, hunted: 0 }).mercy += 3; return done(); }; // taking in someone from the other side goes on the war record
  if (choice === 'elite') { const s = joinSquad(c); if (!s) return 'Every squad already has a commander'; s.elite = { name: p.name, co: 5 }; return kept(); }
  if (choice === 'new') {
    const e = pay(c, NEW_SUIT_COST); if (e) return e;
    const h = newHero(c, p.name, 4, ACE_STATS[p.lineage], p.lineage, FACTION_COLS[c.heroes.length % FACTION_COLS.length], false); forgeAce(c, h); h.history.push(story); c.heroes.push(h); return kept();
  }
  const h = c.heroes.find(q => q.id === choice); if (!h) return 'No such suit';
  h.pilot = newHero(c, p.name, 4, ACE_STATS[h.suit.lineage], h.suit.lineage, h.suit.col, false).pilot; forgeAce(c, h, 1, false); h.suit.tunedFor = h.pilot.id; h.history.push(story); return kept();
}
/**
 * Machine generation, bought between runs: a new ace's suit is built in that generation (or the lost machine's, for a successor),
 * and the pilot has trained on machines that new, so their Piloting is one higher for each level bought (up to their stat limit).
 */
export function forgeAce(c: Campaign, h: Hero, heirGen = 1, suit = true) {
  const lv = c.meta?.forge ?? 0;
  if (suit) h.suit.gen = Math.max(1, Math.min(GEN_MAX, Math.max(heirGen, 1 + lv)));
  h.pilot.stats.pi = Math.min(statCap(h.pilot, c), Math.floor(h.pilot.stats.pi) + lv);
}
export function promote(c: Campaign, p: Promotion, choice: string): string {
  if (p.join) return join(c, p, choice);
  const s = c.squads.find(q => q.id === p.squadId), done = () => { c.pending = c.pending.filter(x => x !== p); if (s) { s.starXP = 0; s.starKill = 0; } return ''; };
  if (p.lead && choice !== 'new') return choice === 'stay' ? '' : 'The main character takes a custom suit, nothing else'; // their offer waits until the suit can be paid for
  if (!s || choice === 'stay') return done();
  if (choice === 'elite') { if (s.elite) return 'That squad already has a commander'; s.elite = { name: p.name, co: 5 }; return done(); }
  if (choice === 'new') {
    const e = pay(c, NEW_SUIT_COST); if (e) return e;
    const heirloom = p.lead && c.lead && !c.lead.id ? c.lead.suit : undefined, lin = heirloom?.lineage ?? p.lineage; // a successor's machine follows the one that was lost
    const h = newHero(c, p.name, 4, ACE_STATS[lin], lin, FACTION_COLS[c.heroes.length % FACTION_COLS.length], false); h.pilot.path = p.path; c.heroes.push(h);
    forgeAce(c, h, heirloom?.gen ?? 1);
    if (p.lead && c.lead && !c.lead.id) leadPromoted(c, h);
    s.xp = Math.round(s.xp * 0.85); return done();
  }
  const h = c.heroes.find(q => q.id === choice); if (!h) return 'No such suit';
  const old = h.pilot.id; h.pilot = newHero(c, p.name, 4, ACE_STATS[h.suit.lineage], h.suit.lineage, h.suit.col, false).pilot; h.pilot.path = p.path; forgeAce(c, h, 1, false);
  if (h.suit.tunedFor !== old) h.suit.tunedFor = h.pilot.id; else h.suit.tunedFor = h.pilot.id;
  s.xp = Math.round(s.xp * 0.85); return done();
}

/* ---------- captured enemy suits: sell them, keep them as spare parts, or let the lab copy a newer generation ---------- */
export const capKey = (k: string) => { const [v, g] = k.split(':'); return { v: v as VarKey, gen: +g }; };
export const capValue = (k: string) => { const { v, gen } = capKey(k); return Math.round((VARIANTS[v].price / 5) * (1 + ECON.genRefill * (gen - 1)) * ECON.capSell); };
const takeCap = (c: Campaign, k: string, n: number) => { c.captured![k] -= n; if (c.captured![k] <= 0) delete c.captured![k]; };
export function sellCaptured(c: Campaign, k: string): string { const n = c.captured?.[k] ?? 0; if (!n) return 'Nothing of that kind is held'; c.funds += n * capValue(k); takeCap(c, k, n); return ''; }
export function spareCaptured(c: Campaign, k: string): string { const n = c.captured?.[k] ?? 0; if (!n) return 'Nothing of that kind is held'; give(c, 'spare', n); takeCap(c, k, n); return ''; }
/** Why the lab cannot use this kind of captured suit, or '' when it can. */
export function studyBlock(c: Campaign, k: string): string {
  const { v, gen } = capKey(k);
  if (gen < 2) return 'Gen 1 suits teach the lab nothing';
  if (c.gens[v] >= gen) return `Your ${VARIANTS[v].name} squads already field Gen ${gen}`;
  if (c.gens[v] < gen - 1) return `Your ${VARIANTS[v].name} squads need Gen ${gen - 1} first`;
  return '';
}
/** The lab takes captured suits apart: after enough of one kind, every squad of that type moves up to that generation at no research cost. */
export function studyCaptured(c: Campaign, k: string): string {
  const n = c.captured?.[k] ?? 0, e = n ? studyBlock(c, k) : 'Nothing of that kind is held'; if (e) return e;
  const { v, gen } = capKey(k); c.study ??= {};
  const use = Math.min(n, ECON.capStudy - (c.study[k] ?? 0)); c.study[k] = (c.study[k] ?? 0) + use; takeCap(c, k, use);
  if (c.study[k] >= ECON.capStudy) { c.gens[v] = gen; delete c.study[k]; if (c.research && c.research.variant === v && c.research.gen <= gen) c.research = null; }
  return '';
}
/** Fit the next Mk of a mothership part. */
export function buyShipPart(c: Campaign, k: ShipKey): string {
  const lv = c.ship?.[k] ?? 1; if (lv >= 3) return 'That part is at its best already';
  const e = pay(c, SHIP_PARTS[k][lv + 1]!.price); if (!e) { c.ship = { ...(c.ship ?? startShip(c.meta)), [k]: lv + 1 }; } return e;
}
