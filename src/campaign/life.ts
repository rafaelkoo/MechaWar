// The main character's life: who they are, who they grow close to, what they feel when things happen,
// and the story the campaign writes about them. English is the source text; the screen translates it.
// Nothing here is random: the same battle always writes the same lines.
import { ECON, LINEAGES, RNG } from '../core/config';
import type { BattleResult, Campaign, Fight, Hero, Lead, Life, Mission, Squad, Tal, VarKey } from '../core/types';
export type { Life } from '../core/types';
import { pilotName, recordEffects, statCap } from './state';
import { fits, leanOf, pickLine } from '../story/deck';
import { missionSpot } from '../ui/screens';
const fitsLine = (sec: string, ctx: Record<string, string>) => fits(sec, ctx)[0]?.en;

export type Nature = 'fire' | 'ice' | 'heart';
export type Mood = 'rage' | 'resolve' | 'grief' | 'shaken';
/** What kind of person they are decides what a loss does to them. */
export const NATURES: Record<Nature, { n: string; d: string }> = {
  fire: { n: 'Hot-blooded', d: 'Loss makes them fight harder and wilder. A friend killed or the ship destroyed puts them in a rage.' },
  ice: { n: 'Cold', d: 'Loss makes them precise. A friend killed gives them resolve, and little else moves them.' },
  heart: { n: 'Gentle', d: 'Loss hurts. A friend killed brings grief, but they hold the friends they have left closer.' },
};
/** A feeling lasts for the next missions they fly and changes how they fight once they are an Ace. */
export const MOODS: Record<Mood, { n: string; att: number; def: number }> = {
  rage: { n: 'Rage', att: 2, def: -1 }, resolve: { n: 'Resolve', att: 1, def: 1 }, grief: { n: 'Grief', att: -1, def: -1 }, shaken: { n: 'Shaken', att: 0, def: -1 },
};
/** How rare a talent is: harder contracts offer rarer ones. */
export const RARITY = ['Common', 'Rare', 'Legendary', 'Fused'];
export interface TalentDef {
  n: string; g: 'grow' | 'fight' | 'bond' | 'army'; r: number; max: number;
  /** Works from the first day. The others only matter once the main character flies a suit of their own. */
  early?: boolean;
  /** A closest wingmate can learn it (at level 1). */
  teach?: boolean;
  /** What it does at this level. */
  d: (l: number) => string;
  /** A fused talent: made from these two, each at its highest level. Never offered as a reward. */
  from?: [string, string];
}
const PART = [1, 0.5, 0.35, 0.2], LEAD_ATT = [0, 1, 1, 2], QUICK = [1, 1.25, 1.4, 1.55], RICH_PAY = [0, 5000, 8000, 12000];
export const RICH = RICH_PAY[1];
/**
 * The main character gathers talents over their life: one at the start, more as rewards for contracts. Getting one they already hold raises it a level.
 * `g` is the family a talent belongs to; a successor's version of a talent comes from the same family.
 */
export const TALENTS: Record<string, TalentDef> = {
  // growing up
  quick: { n: 'Quick study', g: 'grow', r: 0, max: 3, early: true, d: l => `Earns Road to Ace progress ${Math.round((QUICK[l] - 1) * 100)}% faster as a squad pilot.` },
  born: { n: 'Born pilot', g: 'grow', r: 1, max: 3, teach: true, d: l => `Reaction +${l} and Piloting +${l} as an Ace.` },
  eye: { n: 'Sharp eye', g: 'grow', r: 0, max: 3, teach: true, d: l => `Shooting +${l + 1} as an Ace.` },
  duelist: { n: 'Duelist', g: 'grow', r: 0, max: 3, teach: true, d: l => `Melee +${l + 1} as an Ace.` },
  gifted: { n: 'Gifted', g: 'grow', r: 2, max: 3, teach: true, d: l => `${l + 1} free stat points as an Ace.` },
  survivor: { n: 'Survivor', g: 'grow', r: 1, max: 3, teach: true, d: l => `Back from the brink gives ${l + 1} stat points, not 1.` },
  hunter: { n: 'Ace hunter', g: 'grow', r: 2, max: 3, teach: true, d: l => `An enemy ace shot down gives ${l + 1} stat points, not 1.` },
  // how they fight
  glass: { n: 'All or nothing', g: 'fight', r: 1, max: 3, teach: true, d: l => `Attack +${l} and defence −1 in every battle.` },
  blaze: { n: 'Burning bright', g: 'fight', r: 2, max: 3, d: l => `Attack +${l + 1} in every battle. Much less likely to live through the final battle.` },
  star: { n: 'Lucky star', g: 'fight', r: 1, max: 3, d: l => `More likely to live through the final battle: +${l + 1} on the roll.` },
  // people and feelings
  company: { n: 'Easy company', g: 'bond', r: 0, max: 3, early: true, d: l => `Makes friends ${l + 1} times as fast.` },
  wing: { n: 'Wingmate', g: 'bond', r: 1, max: 3, d: l => `Attack +${l} and defence +1 in a battle flown with a living friend.` },
  loner: { n: 'Lone wolf', g: 'bond', r: 1, max: 3, d: l => `Makes no friends, so never loses one. Attack +${l} and defence +1 when no other ace flies with them.` },
  iron: { n: 'Iron heart', g: 'bond', r: 1, max: 1, d: () => 'Grief and being shaken never lower their attack or defence.' },
  berserk: { n: 'Berserker', g: 'bond', r: 1, max: 3, d: l => `Rage gives attack +${l + 2} and defence −2, not +2 and −1.` },
  memory: { n: 'Long memory', g: 'bond', r: 0, max: 3, d: l => `Feelings last ${l + 3} missions, not 2.` },
  // the army around them
  tough: { n: 'Hard to hurt', g: 'army', r: 0, max: 1, teach: true, d: () => 'Never misses a mission to an injury.' },
  light: { n: 'Light touch', g: 'army', r: 0, max: 3, teach: true, d: l => `Repairs to their suit cost ${Math.round(PART[l] * 100)}% of the usual.` },
  volunteer: { n: 'Volunteer', g: 'army', r: 0, max: 3, teach: true, d: l => `Flies for ${Math.round(PART[l] * 100)}% of the usual pay.` },
  rich: { n: 'Rich family', g: 'army', r: 0, max: 3, early: true, d: l => `Sends ${RICH_PAY[l].toLocaleString()} in funds when it is gained.` },
  // added 18 Dec: twenty more
  steady: { n: 'Steady hands', g: 'grow', r: 0, max: 3, teach: true, d: l => `Endurance +${l + 1} as an Ace.` },
  veteran: { n: 'Old soldier', g: 'grow', r: 0, max: 3, teach: true, d: l => `Command +${l} as an Ace.` },
  reflex: { n: 'Quick reflexes', g: 'grow', r: 1, max: 3, teach: true, d: l => `Reaction +${l + 1} as an Ace.` },
  prodigy: { n: 'Prodigy', g: 'grow', r: 2, max: 3, d: l => `Reaction, Piloting, Shooting, Melee and Endurance +${l} as an Ace.` },
  armour: { n: 'Thick skin', g: 'fight', r: 0, max: 3, teach: true, d: l => `Their suit has ${l * 10}% more health.` },
  swift: { n: 'Light feet', g: 'fight', r: 0, max: 3, teach: true, d: l => `Their suit moves ${l * 8}% faster.` },
  trigger: { n: 'Quick trigger', g: 'fight', r: 1, max: 3, teach: true, d: l => `Their weapons fire ${l * 8}% faster.` },
  weak: { n: 'Eye for weak points', g: 'fight', r: 1, max: 3, teach: true, d: l => `Weak-point hit chance +${l * 5}%.` },
  opener: { n: 'First strike', g: 'fight', r: 0, max: 3, d: l => `Attack +${l + 1} for the first 20 seconds of a battle.` },
  lastst: { n: 'Last stand', g: 'fight', r: 1, max: 3, d: l => `Below 30% suit health: attack +${l + 1} and defence +${l}.` },
  regen: { n: 'Field repairs', g: 'fight', r: 1, max: 3, d: l => `Their suit regains ${(l * 0.3).toFixed(1)}% of its health a second in battle.` },
  heatsink: { n: 'Cool running', g: 'fight', r: 0, max: 3, teach: true, d: l => `Their suit builds up ${l * 15}% less heat.` },
  leader: { n: 'Born leader', g: 'bond', r: 1, max: 3, d: l => `Every other ace in the same battle: attack +${LEAD_ATT[l]}.` },
  rival: { n: 'Rival\'s eye', g: 'bond', r: 1, max: 3, d: l => `Attack +${l + 1} against enemy aces.` },
  guardian: { n: 'Guardian', g: 'bond', r: 0, max: 3, d: l => `Defence +${l} in a battle flown with a living friend.` },
  sworn: { n: 'Sworn brothers', g: 'bond', r: 2, max: 3, d: l => `Defence +1 for each living friend in the same battle, up to +${l}.` },
  scavenger: { n: 'Scavenger', g: 'army', r: 0, max: 3, early: true, d: l => `A won contract pays ${l * 5}% more.` },
  drill: { n: 'Drill sergeant', g: 'army', r: 1, max: 3, early: true, d: l => `Squads in a battle they fly in earn ${l * 10}% more XP.` },
  mechanic: { n: 'Ace mechanic', g: 'army', r: 1, max: 3, early: true, d: l => `Repairs to every ace's suit cost ${100 - l * 10}% of the usual.` },
  popular: { n: 'Poster pilot', g: 'army', r: 1, max: 3, early: true, d: l => `A finished run pays ${l * 2} more upgrade points while they live.` },
  // fused: two talents at their highest level become one, and free a place
  allround: { n: 'All-round ace', g: 'grow', r: 3, max: 1, from: ['eye', 'duelist'], d: () => 'Shooting +5 and Melee +5 as an Ace.' },
  newborn: { n: 'Awakened instinct', g: 'grow', r: 3, max: 1, from: ['born', 'reflex'], d: () => 'Reaction +8 and Piloting +4 as an Ace.' },
  undying: { n: 'Undying', g: 'grow', r: 3, max: 1, from: ['survivor', 'star'], d: () => 'Back from the brink gives 5 stat points; +6 on the roll to live through the final battle.' },
  apex: { n: 'Apex hunter', g: 'grow', r: 3, max: 1, from: ['hunter', 'rival'], d: () => 'An enemy ace shot down gives 5 stat points; attack +5 against enemy aces.' },
  nova: { n: 'Supernova', g: 'fight', r: 3, max: 1, from: ['glass', 'blaze'], d: () => 'Attack +8 and defence −1 in every battle. Much less likely to live through the final battle.' },
  fortress: { n: 'Living fortress', g: 'fight', r: 3, max: 1, from: ['armour', 'regen'], d: () => 'Their suit has 40% more health and regains 1.2% of it a second.' },
  storm: { n: 'Storm', g: 'fight', r: 3, max: 1, from: ['swift', 'trigger'], d: () => 'Their suit moves 30% faster and its weapons fire 30% faster.' },
  fury: { n: 'Unbroken fury', g: 'fight', r: 3, max: 1, from: ['berserk', 'lastst'], d: () => 'Rage gives attack +6 and defence −1; below 30% suit health attack +5 and defence +4.' },
  twinstar: { n: 'Twin stars', g: 'bond', r: 3, max: 1, from: ['wing', 'company'], d: () => 'Makes friends 4 times as fast; attack +4 and defence +3 in a battle flown with a living friend.' },
  banner: { n: 'Banner of the wing', g: 'bond', r: 3, max: 1, from: ['leader', 'guardian'], d: () => 'Every other ace in the same battle: attack +3. Their own attack +1 and defence +3 with a living friend.' },
  workshop: { n: 'Own workshop', g: 'army', r: 3, max: 1, from: ['light', 'mechanic'], d: () => 'Their own suit is repaired free; every other ace\'s for half.' },
  icon: { n: 'Living legend', g: 'army', r: 3, max: 1, from: ['volunteer', 'popular'], d: () => 'Flies for nothing; a finished run pays 8 more upgrade points while they live.' },
};
export const TALENT_KEYS = Object.keys(TALENTS).filter(k => !TALENTS[k].from);
/** The fused talents and what makes them. */
export const FUSED = Object.keys(TALENTS).filter(k => TALENTS[k].from);
/** Talents the main character can hold at once. Past that, rewards only raise the ones they have. */
export const TALENT_CAP = 6;
/** Missions flown together before two pilots count as friends, and as the closest of wingmates. */
export const FRIEND = 3, CLOSE = 8, MOOD_LASTS = 2;
/** The level of a talent the main character holds, 0 when they do not. */
export const gift = (c: Campaign, k: string): number => c.lead?.talents?.[k] ?? 0;
/** The same for any ace of yours: the main character's own level, or 1 for the one talent a wingmate was taught. */
export const giftOf = (c: Campaign, h: Hero, k: string): number => (c.lead?.id === h.id ? gift(c, k) : h.learned === k ? 1 : 0);
/** Share of the usual cost: repairs for a Light touch, pay for a Volunteer. */
export const partOf = (c: Campaign, h: Hero, k: 'light' | 'volunteer') => {
  if (k === 'volunteer') return giftOf(c, h, 'icon') ? 0 : PART[giftOf(c, h, k)];
  if (giftOf(c, h, 'workshop')) return 0;
  return PART[giftOf(c, h, k)] * (gift(c, 'workshop') ? 0.5 : 1 - gift(c, 'mechanic') * 0.1); // the main character's mechanic looks after every ace
};
/** Extra stat points: from Back from the brink (Survivor, Undying) and for each enemy ace shot down (Ace hunter, Apex hunter). */
export const brinkPts = (c: Campaign, h: Hero) => (giftOf(c, h, 'undying') ? 4 : giftOf(c, h, 'survivor'));
export const huntPts = (c: Campaign, h: Hero) => (giftOf(c, h, 'apex') ? 4 : giftOf(c, h, 'hunter'));
export const quickMul = (c: Campaign) => QUICK[gift(c, 'quick')];
/** What a feeling does in battle for this main character: a Berserker's rage is wilder. */
export const moodOf = (c: Campaign, k: string): { n: string; att: number; def: number } => (k === 'rage' && gift(c, 'fury') ? { n: MOODS.rage.n, att: 6, def: -1 } : k === 'rage' && gift(c, 'berserk') ? { n: MOODS.rage.n, att: 2 + gift(c, 'berserk'), def: -2 } : MOODS[k as Mood]);

const blank = (): NonNullable<Lead['n']> => ({ missions: 0, kills: 0, downs: 0, saved: 0, lost: 0 });
/** Fills in what an older save's main character is missing, so every screen can rely on it. */
export function fullLead(c: Campaign): Lead | undefined { const L = c.lead; if (L) { L.bonds ??= {}; L.story ??= []; L.n ??= blank(); L.talents ??= L.talent && TALENTS[L.talent] ? { [L.talent]: 1 } : {}; } return L; }
export const tell = (c: Campaign, t: string) => { const L = fullLead(c); if (L && !L.end) L.story!.push({ w: c.week, t }); };
export const leadHero = (c: Campaign): Hero | undefined => (c.lead?.id ? c.heroes.find(h => h.id === c.lead!.id) : undefined);
export const leadSquad = (c: Campaign): Squad | undefined => (c.lead && !c.lead.id && c.lead.squad ? c.squads.find(s => s.id === c.lead!.squad) : undefined);

/** The stats a talent adds once its holder flies a suit of their own, going from one level to another. */
function train(c: Campaign, h: Hero, k: string, from: number, to: number) {
  const st = h.pilot.stats, cap = statCap(h.pilot, c), up = (key: 're' | 'pi' | 'sh' | 'me', n: number) => { st[key] = n < 0 ? Math.max(1, st[key] + n) : Math.min(Math.max(st[key], cap), st[key] + n); };
  const total = (l: number) => (l ? l + 1 : 0);
  const st5 = (n: number) => { for (const q of ['re', 'pi', 'sh', 'me'] as const) up(q, n); st.en += n; };
  if (k === 'born') { up('re', to - from); up('pi', to - from); }
  else if (k === 'steady') st.en += total(to) - total(from);
  else if (k === 'veteran') st.co += to - from;
  else if (k === 'reflex') up('re', total(to) - total(from));
  else if (k === 'prodigy') st5(to - from);
  else if (k === 'allround') { up('sh', 5 * (to - from)); up('me', 5 * (to - from)); }
  else if (k === 'newborn') { up('re', 8 * (to - from)); up('pi', 4 * (to - from)); }
  else if (k === 'eye') up('sh', total(to) - total(from));
  else if (k === 'duelist') up('me', total(to) - total(from));
  else if (k === 'gifted') h.pilot.points += total(to) - total(from);
}
/** The main character gains a talent, or a level of one they hold. Returns false when it is already at its highest or there is no room for a new one. */
export function gainTalent(c: Campaign, k: string, quiet = false): boolean {
  const L = fullLead(c), T = TALENTS[k]; if (!L || !T) return false;
  const have = L.talents![k] ?? 0; if (have >= T.max || (!have && Object.keys(L.talents!).length >= TALENT_CAP)) return false;
  L.talents![k] = have + 1;
  if (k === 'rich') c.funds += RICH_PAY[have + 1];
  const h = leadHero(c); if (h) train(c, h, k, have, have + 1);
  if (!quiet) tell(c, have ? `Their talent ${T.n} grew to level ${have + 1}` : `Found a new talent: ${T.n}`);
  fuse(c);
  return true;
}
/** Two talents at their highest level that make a fused one become it, and free a place. Each fusion found is kept in `c.fused` for the Upgrades save to remember. */
export function fuse(c: Campaign): string[] {
  const L = fullLead(c); if (!L) return [];
  const made: string[] = []; let again = true;
  while (again) {
    again = false;
    for (const k of FUSED) {
      const [a, b] = TALENTS[k].from!, tl = L.talents!;
      if (tl[k] || (tl[a] ?? 0) < TALENTS[a].max || (tl[b] ?? 0) < TALENTS[b].max) continue;
      const h = leadHero(c); if (h) { train(c, h, a, tl[a], 0); train(c, h, b, tl[b], 0); train(c, h, k, 0, 1); }
      delete tl[a]; delete tl[b]; tl[k] = 1;
      (c.fused ??= []).includes(k) || c.fused.push(k); (c.fuseNew ??= []).push(k);
      tell(c, `New fused talent: ${TALENTS[k].n}`); made.push(k); again = true;
    }
  }
  return made;
}
/** Three talents to choose from, as a contract's reward: rarer ones from harder contracts, never one that cannot be taken. */
export function talentOffer(c: Campaign, tier: number, r: RNG): string[] {
  const L = fullLead(c); if (!L || L.fell || L.end) return [];
  const held = L.talents!, full = Object.keys(held).length >= TALENT_CAP;
  const pool = TALENT_KEYS.filter(k => {
    const T = TALENTS[k], lv = held[k] ?? 0;
    if (T.r > tier || lv >= T.max || (!lv && full)) return false;
    if (k === 'quick' && L.id) return false; // nothing left to learn faster
    if (FUSED.some(f => held[f] && TALENTS[f].from!.includes(k))) return false; // already part of a fused talent
    if (k === 'loner' && held.twinstar) return false;
    if ((k === 'wing' && held.loner) || (k === 'loner' && (held.wing || held.company))) return false; // a lone wolf has no wingmates
    return true;
  });
  const out: string[] = [];
  while (out.length < 3 && pool.length) {
    const w = pool.map(k => 1 + 2 * Math.max(0, TALENTS[k].r - tier + 1)), sum = w.reduce((a, b) => a + b, 0); // the contract's own rarity comes up most
    let x = r.next() * sum, i = 0; while (i < pool.length - 1 && (x -= w[i]) > 0) i++;
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}
/** What a closest wingmate could learn from the main character. */
export const teachable = (c: Campaign, h: Hero) => (h.learned || c.lead?.id === h.id ? [] : Object.keys(fullLead(c)?.talents ?? {}).filter(k => TALENTS[k]?.teach));
export function teach(c: Campaign, h: Hero, k: string): string {
  if (!teachable(c, h).includes(k)) return 'They cannot learn that';
  h.learned = k; train(c, h, k, 0, 1);
  h.history.push(`Week ${c.week}: learned ${TALENTS[k].n} from ${c.lead!.name}`); tell(c, `Taught ${h.pilot.name} what they know: ${TALENTS[k].n}`);
  return '';
}
/** A successor's talents: each one the last life held, half of them as it was and half as another of the same family. Levels start again at 1. */
export function inherit(talents: Record<string, number>, r: RNG): Record<string, number> {
  const out: Record<string, number> = {};
  const flat: Record<string, number> = {}; // a fused talent goes back to the two it was made from, each to be learned again
  for (const k of Object.keys(talents).filter(q => TALENTS[q])) { if (TALENTS[k].from) for (const q of TALENTS[k].from!) flat[q] = 1; else flat[k] = talents[k]; }
  const split = Object.keys(talents).filter(q => TALENTS[q]?.from).flatMap(q => TALENTS[q].from!);
  for (const k of split) if (Object.keys(out).length < TALENT_CAP) out[k] = 1;
  talents = flat;
  for (const k of Object.keys(talents).filter(q => !split.includes(q)).slice(0, Math.max(0, TALENT_CAP - Object.keys(out).length))) {
    const kin = TALENT_KEYS.filter(q => TALENTS[q].g === TALENTS[k].g && q !== k && !talents[q] && !out[q] && !(q === 'loner' && (out.wing || out.company || talents.wing || talents.company)) && !(q === 'wing' && (out.loner || talents.loner)));
    out[kin.length && r.chance(0.5) ? r.pick(kin) : k] = 1;
  }
  return out;
}
export function mentorTeachCap(co: number): number {
  return co >= 8 ? 3 : co >= 5 ? 2 : 1;
}
export function mentorOffers(c: Campaign, life: Life): { k: string; lv: number }[] {
  const L = fullLead(c); if (!L || L.fell || L.end) return [];
  const held = L.talents!, full = Object.keys(held).length >= TALENT_CAP;
  const cap = mentorTeachCap(life.pilot?.stats.co ?? 3);
  const out: { k: string; lv: number }[] = [];
  for (const [k, rawLv] of Object.entries(life.talents ?? {})) {
    const T = TALENTS[k]; if (!T || rawLv <= 0) continue;
    const have = held[k] ?? 0;
    if (!have && full) continue;
    if ((k === 'wing' && held.loner) || (k === 'loner' && (held.wing || held.company))) continue;
    const target = Math.min(rawLv, cap, T.max);
    if (target > have) out.push({ k, lv: target });
  }
  return out;
}
export function maybeOfferMentor(c: Campaign, lives: Life[], r: RNG): boolean {
  const L = fullLead(c);
  if (!L || c.over || L.fell || L.end || L.mentor || c.week < 2) return false;
  if ((c.picks ?? []).some(p => p.kind === 'mentor')) return false;
  const pool = lives.filter(l => l.how !== 'died' && l.name !== L.name && mentorOffers(c, l).length > 0);
  if (!pool.length || !r.chance(0.25)) return false;
  const m = r.pick(pool), co = m.pilot?.stats.co ?? 3, keys = mentorOffers(c, m);
  (c.picks ??= []).push({ kind: 'mentor', lifeId: m.id, name: m.name, title: m.title, co, maxLv: mentorTeachCap(co), keys });
  return true;
}
export function acceptMentor(c: Campaign, lifeId: string, name: string, co: number, k: string, targetLv: number): string {
  const L = fullLead(c), T = TALENTS[k];
  if (!L || !T) return 'No student available';
  if (L.mentor) return 'Already has a teacher';
  const have = L.talents![k] ?? 0;
  if (targetLv <= have) return 'Already knows this skill at that level';
  if (!have && Object.keys(L.talents!).length >= TALENT_CAP) return 'No free talent slot';
  L.mentor = { id: lifeId, name, co };
  while ((L.talents![k] ?? 0) < targetLv && gainTalent(c, k, true)) {}
  tell(c, `Became the student of ${name}`); tell(c, (L.talents![k] ?? 1) > 1 ? `Their talent ${T.n} grew to level ${L.talents![k]}` : `Found a new talent: ${T.n}`);
  return '';
}
export function lifeRecord(c: Campaign): Life | undefined {
  const L = fullLead(c); if (!L) return undefined;
  const h = leadHero(c), suit = h ? { lineage: h.suit.lineage, gen: h.suit.gen } : L.last;
  return { type: L.type ?? 0,  id: `${c.seed}:${L.life ?? 1}:${L.name}`, name: L.name, title: lifeTitle(c), how: L.end?.how ?? (L.fell ? 'died' : 'left'), week: L.end?.week ?? L.fell ?? c.week, nature: L.nature ?? 'ice', talents: { ...L.talents }, story: [...L.story!], kills: L.n!.kills, missions: L.n!.missions, life: L.life ?? 1, commander: c.name, suit,
    mentor: L.mentor ? { ...L.mentor } : undefined, fights: L.fights ? [...L.fights] : undefined, origin: L.origin, faction: c.faction, war: c.war ?? 0,
    aces: c.heroes.map(q => ({ name: q.pilot.name, rank: q.pilot.rank, lineage: q.suit.lineage, gen: q.suit.gen, stats: { ...q.pilot.stats }, learned: q.learned, parts: { ...q.suit.parts }, human: q.pilot.human, hl: q.pilot.hl })),
    pilot: h ? { rank: h.pilot.rank, stats: { ...h.pilot.stats }, lineage: h.suit.lineage, gen: h.suit.gen, parts: { ...h.suit.parts }, human: h.pilot.human, hl: h.pilot.hl } : L.lastPilot };
}

/** A new campaign's main character: an ordinary pilot in one of the starting squads. `talent` is the one they start with, or the set a successor inherits. */
export function newLead(c: Campaign, name: string, variant: VarKey, nature: Nature, talent: string | Record<string, number>, heir?: { name: string; life: number; suit?: Lead['suit'] }, type = 0) {
  const s = c.squads.find(q => q.variant === variant) ?? c.squads[0];
  c.lead = { origin: s.variant, type, id: '', name: name.trim().slice(0, 24) || 'Rookie', since: c.week, squad: s.id, nature, talents: {}, bonds: {}, story: [], n: blank(), life: heir ? heir.life + 1 : 1, heirOf: heir?.name, suit: heir?.suit };
  const start = typeof talent === 'string' ? [TALENTS[talent] ? talent : TALENT_KEYS[0]] : Object.keys(talent).filter(k => TALENTS[k]);
  for (const k of start) gainTalent(c, k, true);
  if (heir) tell(c, `Took up the fight after ${heir.name}`);
  tell(c, `Joined ${s.name} squad as a recruit pilot`);
}
/** What the main character brings into a battle as attack and defence: the feeling they carry and what their talents add. `aces` are the aces flying this mission. */
/** The main character's specialty level: 1 with the type, plus what was bought between runs. */
export const leadLevel = (c: Campaign) => Math.min(3, 1 + (c.meta?.[`sp${c.lead?.type ?? 0}`] ?? 0));
export function leadMods(c: Campaign, aces: string[] = []): { att: number; def: number } {
  const L = c.lead; if (!L) return { att: 0, def: 0 };
  let att = 0, def = 0; const m = L.mood;
  if (m && !(gift(c, 'iron') && (m.k === 'grief' || m.k === 'shaken'))) { const f = moodOf(c, m.k); att += (L.type ?? 0) === 0 ? Math.max(0, f.att) : f.att; def += (L.type ?? 0) === 0 ? Math.max(0, f.def) : f.def; } // a Natural is never pulled down by a mood
  if (L.path === 'kill') att += 1; // the kill path: every shot means it
  if (gift(c, 'glass')) { att += gift(c, 'glass'); def -= 1; }
  if (gift(c, 'blaze')) att += gift(c, 'blaze') + 1;
  if (gift(c, 'nova')) { att += 8; def -= 1; }
  const others = aces.filter(id => id !== L.id), friends = others.filter(id => { const b = L.bonds?.[id]; return !!b && b.n >= FRIEND && !b.lost; }).length;
  if (friends) {
    if (gift(c, 'wing')) { att += gift(c, 'wing'); def += 1; }
    if (gift(c, 'twinstar')) { att += 4; def += 3; }
    if (gift(c, 'guardian')) def += gift(c, 'guardian');
    if (gift(c, 'banner')) { att += 1; def += 3; }
    if (gift(c, 'sworn')) def += Math.min(friends, gift(c, 'sworn'));
  }
  if (gift(c, 'loner') && !others.length) { att += gift(c, 'loner'); def += 1; }
  return { att, def };
}
/**
 * Where the main character aims, from their story: Mercy on the record, a teacher and a gentle nature pull towards disabling;
 * Blood, friends lost, a hot-blooded nature and rage towards the kill. After the one big turn of their life (`path`) it is fixed.
 */
export function leadIntent(c: Campaign): 'disable' | 'kill' | 'any' {
  const L = c.lead; if (!L) return 'any'; if (L.path) return L.path;
  const fx = recordEffects(c), lost = Object.values(L.bonds ?? {}).filter(b => b.lost).length;
  const score = fx.blood - fx.mercy + (L.nature === 'fire' ? 1 : L.nature === 'heart' ? -1 : 0) + (L.mood?.k === 'rage' ? 2 : 0) + Math.min(2, lost) - (L.mentor ? 1 : 0);
  return score >= 2 ? 'kill' : score <= -2 ? 'disable' : 'any';
}
/** A line from the story script in the main character's own voice (by their nature), written into their story. False if none fits. */
export function voice(c: Campaign, sec: string, vars: Record<string, string | undefined> = {}, ctx: Record<string, string | undefined> = {}): boolean {
  const L = c.lead; if (!L) return false;
  const p = pickLine(c, sec, { nature: L.nature ?? 'ice', ...ctx }, { name: L.name, ...vars }, new RNG((c.seed ^ (c.week * 7919) ^ (sec.length * 104729) ^ ((c.story?.used.length ?? 0) * 31)) | 0));
  if (p) tell(c, p.text); return !!p;
}
const PATH_TAG = { disable: 'disarm', kill: 'kill' } as const;
/**
 * The one big turn, once a life: an enemy the main character disabled blows itself up and hits one of their own. If it has not
 * happened by contract 7, something else forces the question. The choice waits at the base (Pick 'turn').
 */
export function turnCheck(c: Campaign, res: BattleResult) {
  const L = fullLead(c); if (!L || L.end || L.fell || L.path || L.turned || (c.picks ?? []).some(p => p.kind === 'turn')) return;
  const ref = L.id || L.squad, done = c.run?.done ?? 0, r = new RNG((c.seed ^ (c.week * 9241)) | 0);
  if (!L.fore && done >= 3) { L.fore = true; voice(c, 'turn.foreshadow', {}, { lean: leanOf(c) === 'mercy' ? 'mercy' : 'any' }); }
  let p: { id: string; text: string } | null = null, ev: 'trigger' | 'fallback' = 'trigger', who: string | undefined;
  if (res.turn && res.turn.by === ref) { who = res.turn.hit; p = pickLine(c, 'turn.trigger', {}, { name: L.name, enemy: res.turn.enemy, teammate: who }, r); }
  else if (done >= 7) {
    const mates = res.units.filter(u => u.side === 0 && u.ref !== ref).map(u => u.name);
    ev = 'fallback'; who = mates.length ? r.pick(mates) : c.squads[0]?.name; p = pickLine(c, 'turn.fallback', {}, { name: L.name, teammate: who }, r);
  }
  if (p) (c.picks ??= []).push({ kind: 'turn', text: p.text, ev, who });
}
/** The player's answer to the turn: from now on the main character fights this way for the rest of their life. */
export function takePath(c: Campaign, idx: number, path: 'disable' | 'kill'): string {
  const L = fullLead(c), p = c.picks?.[idx]; if (!L || !p || p.kind !== 'turn') return 'Nothing to decide';
  c.picks!.splice(idx, 1); L.path = path; L.turned = true; L.turnNew = true;
  tell(c, p.text); voice(c, 'turn.choice', { teammate: p.who }, { path: PATH_TAG[path] });
  if (L.mentor) voice(c, 'mentor.react', { teacher: L.mentor.name }, { path: PATH_TAG[path], mood: 'none' });
  L.intent = path;
  return '';
}
/** What each answer would sound like, for the choice card (not marked as used). */
export function pathLines(c: Campaign, who = ''): Record<'disable' | 'kill', string> {
  const L = c.lead, nat = L?.nature ?? 'ice', one = (path: string) => (fitsLine('turn.choice', { path, nature: nat }) ?? '').replace(/\{name\}/g, L?.name ?? '').replace(/\{teammate\}/g, who || 'them');
  return { disable: one('disarm'), kill: one('kill') };
}
/** The fight review: the main character's moments in this battle, told from the script, and how they fight. */
export function fightReview(c: Campaign, m: Mission, res: BattleResult): Fight | undefined {
  const L = fullLead(c); if (!L || !res.hl?.length) return undefined;
  const r = new RNG((m.seed ^ 0xf167) | 0), used: string[] = [], h = leadHero(c), sq = leadSquad(c);
  const mmss = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  const lines: string[] = [];
  for (const x of res.hl) {
    const p = pickLine(c, 'fight.scene', { event: x.ev }, { name: L.name, time: mmss(x.t), enemy: x.enemy, weapon: x.weapon, teammate: x.mate, squad: sq?.name }, r, { mark: false, avoid: used });
    if (p) { lines.push(p.text); used.push(p.id); }
  }
  if (!lines.length) return undefined;
  const lin = h?.suit.lineage, w = res.hl.find(x => x.weapon)?.weapon;
  const style = lin === 'marksman' ? 'sniping' : lin === 'multilock' ? 'multilock' : lin === 'blade' || lin === 'raider' ? 'melee' : h?.suit.parts.bp === 'shd' || h?.suit.parts.bp === 'grd' ? 'guard' : sq?.variant === 'M' ? 'melee' : sq?.variant === 'S' ? 'sniping' : '';
  const st = style && w ? pickLine(c, 'fight.style', { style }, { name: L.name, weapon: w }, r, { mark: false }) : null;
  const f: Fight = { w: c.week, m: m.name, lines, style: st?.text, weapon: w };
  (L.fights ??= []).push(f); if (L.fights.length > 30) L.fights.shift();
  return f;
}
/** After a battle: if where they aim has changed, the story says so. */
export function intentTurn(c: Campaign) {
  const L = fullLead(c); if (!L || L.end || L.fell) return; const now = leadIntent(c), was = L.intent ?? 'any'; if (now === was) return;
  L.intent = now;
  tell(c, now === 'kill' ? 'Stopped aiming for arms and legs. From now on they aim for the cockpit' : now === 'disable' ? 'Started aiming for arms, legs and cameras instead of the pilot' : 'No longer cares where the shot lands, only that the fight ends');
  if (now !== 'any') voice(c, now === 'kill' ? 'life.aimkill' : 'life.aimdisarm');
}
/** What the main character lends every other ace flying with them: Born leader, Banner of the wing. */
export const leadLend = (c: Campaign) => (gift(c, 'banner') ? 3 : LEAD_ATT[gift(c, 'leader')]);
/** The same for any ace of yours: a wingmate who was taught All or nothing fights that way too. */
export const aceMods = (c: Campaign, h: Hero, aces: string[] = []) => (c.lead?.id === h.id ? leadMods(c, aces) : h.learned === 'glass' ? { att: 1, def: -1 } : { att: 0, def: 0 });
/** What talents do inside a battle for this ace: the main character's own, or the one a wingmate was taught. */
export function talBag(c: Campaign, h: Hero): Tal | undefined {
  const g = (k: string) => giftOf(c, h, k), t: Tal = {};
  if (g('armour') || g('fortress')) t.hp = g('fortress') ? 0.4 : g('armour') * 0.1;
  if (g('swift') || g('storm')) t.spd = g('storm') ? 0.3 : g('swift') * 0.08;
  if (g('trigger') || g('storm')) t.rof = g('storm') ? 0.3 : g('trigger') * 0.08;
  if (g('weak')) t.weak = g('weak') * 0.05;
  if (g('opener')) t.open = g('opener') + 1;
  if (g('lastst') || g('fury')) { t.lastA = g('fury') ? 5 : g('lastst') + 1; t.lastD = g('fury') ? 4 : g('lastst'); }
  if (g('regen') || g('fortress')) t.regen = g('fortress') ? 0.012 : g('regen') * 0.003;
  if (g('rival') || g('apex')) t.aceAtt = g('apex') ? 5 : g('rival') + 1;
  if (g('heatsink')) t.heat = g('heatsink') * 0.15;
  return Object.keys(t).length ? t : undefined;
}
/** In the last story contract the record weighs on whether a main character who is shot down lives: Mercy for, Blood against. */
export const leadFate = (c: Campaign) => { const fx = recordEffects(c); return (fx.mercy - fx.blood) * ECON.fate + (gift(c, 'star') ? gift(c, 'star') + 1 : 0) + (gift(c, 'undying') ? 6 : 0) - (gift(c, 'blaze') || gift(c, 'nova') ? 3 : 0); };
function feel(c: Campaign, k: Mood) { c.lead!.mood = { k, left: gift(c, 'memory') ? gift(c, 'memory') + 3 : MOOD_LASTS }; }
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

/** What has to be remembered from before the battle: names of people who may not be there afterwards. */
export interface LifeSnap { heroes: Record<string, string>; cmd: Record<string, string>; rivals: Set<string>; rank: number; gen: number }
export function lifeBefore(c: Campaign): LifeSnap {
  const h = leadHero(c);
  return { heroes: Object.fromEntries(c.heroes.map(q => [q.id, q.pilot.name])), cmd: Object.fromEntries(c.squads.filter(s => s.elite).map(s => [s.id, s.elite!.name])), rivals: new Set(c.rivals.map(r => r.id)), rank: h?.pilot.rank ?? 0, gen: h?.suit.gen ?? 0 };
}

/** After a battle: what happened to the main character, who they grew closer to, who they lost and what that did to them. */
export function lifeAfter(c: Campaign, m: Mission, res: BattleResult, snap: LifeSnap) {
  const L = fullLead(c); if (!L || L.end) return;
  const asAce = !!L.id, me = res.units.find(u => u.side === 0 && u.ref === (asAce ? L.id : L.squad));
  if (!me) return; // stayed at the base
  const N = L.n!, B = L.bonds!, nature = (L.nature ?? 'ice') as Nature;
  N.missions++;
  if (L.mood && --L.mood.left <= 0) delete L.mood;
  if (N.missions === 1) { tell(c, 'Flew their first battle'); voice(c, 'life.firstbattle'); }
  if (L.turnNew && !L.fell) { delete L.turnNew; voice(c, 'turn.firstsortie', {}, { path: PATH_TAG[L.path ?? 'kill'] }); }
  const k0 = N.kills;
  N.kills += asAce ? sum(me.rec.kills) : Math.round(sum(me.rec.kills) / 5);
  if (!k0 && N.kills && !L.fell) voice(c, 'life.firstkill');
  if (L.fell) { tell(c, m.final ? 'Killed in action in the final battle' : 'Killed in action'); voice(c, 'ending.died', { sector: missionSpot(c.seed, m.seed).sector }); return; }
  N.caught = (N.caught ?? 0) + res.units.filter(u => u.side !== 0 && u.surr).length;

  // themselves
  if (asAce) {
    if (me.destroyed) { N.downs++; if (N.downs === 1) { tell(c, 'Shot down for the first time. The suit was lost, the pilot was not'); voice(c, 'life.firstdown'); } }
    for (const id of new Set(me.rec.heroKills)) { const r = c.rivals.find(q => q.id === id); if (r) { N.aces = (N.aces ?? 0) + 1; tell(c, `Shot down the enemy ace ${r.pilot.name}`); voice(c, 'life.acekill', { enemy: r.pilot.name }); } }
    const h = leadHero(c);
    if (h && h.pilot.rank >= 5 && snap.rank < 5) tell(c, 'Became a Legend');
  } else if (me.suits === 0) {
    N.lost++; const s = c.squads.find(q => q.id === L.squad);
    if (res.outcome !== 'win') { L.fell = c.week; tell(c, `${s?.name ?? 'Their'} squad was wiped out, and ${L.name} with it`); return; } // nobody is pulled out of a lost field
    tell(c, `${s?.name ?? 'Their'} squad was wiped out. ${L.name} was the only one to walk away`);
    if (!voice(c, 'life.squadwiped', { squad: s?.name })) tell(c, nature === 'fire' ? 'They swore the next ones would pay for it' : nature === 'heart' ? 'They kept the names of all four' : 'They wrote down what went wrong and slept');
    feel(c, nature === 'fire' ? 'rage' : nature === 'heart' ? 'grief' : 'resolve');
  }
  for (const k of ECON.lifeKills) if (N.kills >= k && N.kills - (asAce ? sum(me.rec.kills) : Math.round(sum(me.rec.kills) / 5)) < k) tell(c, `Reached ${k} kills`);

  // the ship
  if (res.shipLost[0]) {
    tell(c, 'The mothership was destroyed under them');
    if (!voice(c, 'life.shiplost')) tell(c, nature === 'fire' ? 'They took it as an insult' : nature === 'heart' ? 'It shook them: the ship had been home' : 'They counted what was lost and went back to work');
    if (nature === 'fire') feel(c, 'rage'); else if (nature === 'heart') feel(c, 'shaken');
  }

  // friends lost: an ace killed in this battle, or the commander of their own squad
  const fallen: { key: string; name: string; by: string }[] = [];
  for (const u of res.units) {
    if (u.side !== 0) continue;
    if (u.type === 'hero' && u.kia && u.ref !== L.id) { const d = res.duels.find(x => x.lose === u.ref && x.kind === 'destroyed'); fallen.push({ key: u.ref, name: snap.heroes[u.ref] ?? u.name, by: (d && c.rivals.find(r => r.id === d.win)?.pilot.name) || '' }); }
    if (u.type === 'sq' && u.eliteKia && snap.cmd[u.ref]) fallen.push({ key: `cmd:${u.ref}:${snap.cmd[u.ref]}`, name: snap.cmd[u.ref], by: '' });
  }
  let grieved = false;
  for (const f of fallen) {
    const b = B[f.key]; if (!b || b.n < FRIEND || b.lost) continue;
    b.lost = c.week; grieved = true;
    tell(c, f.by ? `Their friend ${f.name} was killed by ${f.by}` : `Their friend ${f.name} was killed in action`);
    if (!voice(c, 'life.frienddead', { friend: f.name, enemy: f.by || undefined })) tell(c, nature === 'fire' ? 'They flew the next sorties in a rage' : nature === 'heart' ? 'They grieved, and held the others closer' : 'They said nothing and flew better');
    feel(c, nature === 'fire' ? 'rage' : nature === 'heart' ? 'grief' : 'resolve');
    // a hot-blooded ace takes it personally: a grudge against the one who did it
    const h = leadHero(c), d = res.duels.find(x => x.lose === f.key && x.kind === 'destroyed'), killer = d && c.rivals.find(r => r.id === d.win && r.status === 'active');
    if (nature === 'fire' && h && killer && !h.pilot.scars.some(s => s.k === 'grudge' && s.vs === killer.id)) { h.pilot.scars.push({ k: 'grudge', vs: killer.id, vsName: killer.pilot.name }); if (h.pilot.scars.length > 4) h.pilot.scars.shift(); }
  }

  // friends made: flying the same contract brings people closer (salvage runs count: there is time to talk)
  const step = 1 + (gift(c, 'twinstar') ? 3 : gift(c, 'company')) + (grieved && nature === 'heart' ? 1 : 0);
  const near: [string, string][] = [];
  if (!gift(c, 'loner')) for (const u of res.units) if (u.side === 0 && u.type === 'hero' && !u.kia && u.ref !== L.id && snap.heroes[u.ref]) near.push([u.ref, snap.heroes[u.ref]]);
  if (!asAce && !gift(c, 'loner')) { const s = c.squads.find(q => q.id === L.squad); if (s?.elite && !me.eliteKia) near.push([`cmd:${s.id}:${s.elite.name}`, s.elite.name]); }
  for (const [key, name] of near) {
    const b = (B[key] ??= { name, n: 0 }), was = b.n; b.n += step; b.name = name;
    if (was < FRIEND && b.n >= FRIEND) { tell(c, `Became friends with ${name}`); voice(c, 'life.bond', { friend: name }); }
    if (was < CLOSE && b.n >= CLOSE) { tell(c, `${name} is now their closest wingmate`); const mate = c.heroes.find(q => q.id === key), keys = mate ? teachable(c, mate) : []; if (mate && keys.length) (c.picks ??= []).push({ kind: 'teach', hero: mate.id, keys }); } // a closest wingmate can learn one of their talents
  }

  // enemies made: someone has sworn to kill them
  for (const r of c.rivals) if (!snap.rivals.has(r.id) && r.avenges && r.pilot.scars.some(s => s.k === 'grudge' && s.vs === L.id)) tell(c, `${r.pilot.name} swore to kill them`);

  // the great battles of the war
  if (m.story) { const which = ['first', 'second', 'last'][Math.min(2, m.story - 1)]; tell(c, `The ${which} great battle of the war was ${res.outcome === 'win' ? 'won' : 'lost'}`); }
  turnCheck(c, res);
}

/**
 * When the week turns. The main character can be killed in any battle: while the war is undecided a successor takes over on the spot,
 * in the same army. The story closes only when the final battle has been fought. Returns a line for the week's report when someone takes over.
 */
export function lifeWeek(c: Campaign): string {
  const L = fullLead(c); if (!L || L.end) return '';
  if (L.fell && !c.over) { const heir = succeed(c); return heir ? `${heir.name} takes up the fight after ${L.name}, in ${c.squads.find(q => q.id === heir.squad)?.name ?? 'a'} squad` : ''; }
  if (L.fell) L.end = { week: c.week, how: 'died' };
  else if (c.over === 'lost') { tell(c, 'Saw the war lost'); voice(c, 'ending.lose', {}, { path: L.path ? PATH_TAG[L.path] : 'none' }); L.end = { week: c.week, how: 'lost' }; }
  else if (c.over === 'won') { tell(c, 'Saw the war won'); voice(c, 'ending.win', {}, { path: L.path ? PATH_TAG[L.path] : 'none' }); L.end = { week: c.week, how: 'won' }; }
  return '';
}
const KIN = ['brother', 'sister', 'cousin', 'student', 'childhood friend'];
/**
 * The one who carries on: family or someone close, an ordinary pilot in the army's best squad. They inherit a version of every talent,
 * at level 1, and are promised a successor machine: when they earn a suit it is built in the style and generation of the one that was lost.
 * The dead main character's life is kept in `c.past`. Returns nothing when there is no squad left to join (the story then ends with the dead).
 */
export function succeed(c: Campaign): Lead | undefined {
  const old = fullLead(c)!, s = [...c.squads].sort((a, b) => b.rank - a.rank || b.xp - a.xp)[0];
  if (!s) { old.end = { week: c.week, how: 'died' }; return undefined; }
  const r = new RNG((c.seed ^ (c.week * 7919) ^ 0x4e17) >>> 0), rel = r.pick(KIN), family = rel === 'brother' || rel === 'sister' || rel === 'cousin';
  const first = pilotName(r).split(' ')[0], sur = old.name.split(' ').slice(1).join(' '), name = family && sur ? `${first} ${sur}` : pilotName(r);
  (c.past ??= []).push(lifeRecord(c)!);
  const gifts = inherit(old.talents!, r);
  c.lead = { origin: s.variant, type: old.type ?? 0, id: '', name, since: c.week, squad: s.id, nature: r.pick(Object.keys(NATURES)), talents: {}, bonds: {}, story: [], n: blank(), life: (old.life ?? 1) + 1, heirOf: old.name, suit: old.last };
  for (const k of Object.keys(gifts)) gainTalent(c, k, true);
  c.picks = (c.picks ?? []).filter(p => p.kind !== 'teach'); // what the dead could have taught went with them
  s.starXP = Math.max(s.starXP ?? 0, 0);
  tell(c, `Took up the fight after ${old.name}`); tell(c, `${old.name} was their ${rel}`); tell(c, `Joined ${s.name} squad as a recruit pilot`); voice(c, 'life.successor', { friend: old.name, squad: s.name }); voice(c, 'life.nextgenfight', { friend: old.name, squad: s.name, frame: old.last ? LINEAGES[old.last.lineage].n : undefined, weapon: old.fights?.[old.fights.length - 1]?.weapon });
  return c.lead;
}
/** A squad pilot's promotion: the main character gets their suit, and what their talent promised. */
export function leadPromoted(c: Campaign, h: Hero) {
  const L = fullLead(c)!; L.id = h.id; delete L.squad;
  h.pilot.human = L.type ?? 0; h.pilot.hl = leadLevel(c);
  for (const [k, lv] of Object.entries(L.talents!)) train(c, h, k, 0, lv); // what their talents promised for the day they got a suit
  const born = c.meta?.stat ?? 0, cap = statCap(h.pilot, c); // bought between runs: every stat higher from the first day in a suit
  if (born) for (const k of Object.keys(h.pilot.stats) as (keyof Hero['pilot']['stats'])[]) h.pilot.stats[k] = Math.min(Math.max(cap, h.pilot.stats[k]), h.pilot.stats[k] + born);
  h.history.push(`Week ${c.week}: the army's main character earned a custom suit`);
  tell(c, `Earned a custom suit and the rank of Ace: a ${LINEAGES[h.suit.lineage].n} frame`); voice(c, 'life.promoted', { frame: LINEAGES[h.suit.lineage].n });
  if (L.suit && L.heirOf) { tell(c, `It is the successor to the machine of ${L.heirOf}`); delete L.suit; }
}
/** The name their story is filed under, from how they fought and what it cost. */
export function lifeTitle(c: Campaign): string {
  const L = fullLead(c); if (!L) return '';
  const fx = recordEffects(c), N = L.n!, friends = Object.values(L.bonds!).filter(b => b.n >= FRIEND), gone = friends.filter(b => b.lost).length;
  const vf = c.story?.vil?.fate, won = L.end?.how === 'won';
  if (vf === 'killed' && won) return 'The Broken Mirror';
  if (vf === 'captured' && won) return 'The Merciful Blade';
  if (L.path === 'disable' && (N.caught ?? 0) >= 15) return 'The Fuse-Cutter';
  if (L.path === 'kill' && (N.aces ?? 0) >= 5) return 'The Cockpit Ghost';
  if (won && L.id && !N.downs) return 'The Unbroken';
  if ((c.record?.met ?? 0) >= 4 && !L.fell && L.end) return 'Third Witness';
  if (!L.id) return 'The Rank and File';
  if (fx.lean === 'blood' && N.kills >= 100) return 'The Reaper';
  if (fx.lean === 'mercy' && fx.mercy >= 3) return 'The One Who Spared';
  if (N.saved >= 2 || N.downs >= 5) return 'The Unkillable';
  if (gone >= 2) return 'The Last of the Wing';
  if (friends.length - gone >= 3) return 'The Heart of the Wing';
  return 'The Veteran';
}
