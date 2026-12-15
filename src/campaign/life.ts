// The main character's life: who they are, who they grow close to, what they feel when things happen,
// and the story the campaign writes about them. English is the source text; the screen translates it.
// Nothing here is random: the same battle always writes the same lines.
import { ECON, LINEAGES } from '../core/config';
import type { BattleResult, Campaign, Hero, Lead, Mission, Squad, VarKey } from '../core/types';
import { recordEffects } from './state';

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
/** One is chosen when the campaign starts. `early` talents work from the first day; the others once the main character flies a suit of their own. */
export const TALENTS: Record<string, { n: string; d: string; early?: boolean }> = {
  // growing up
  quick: { n: 'Quick study', d: 'Earns Road to Ace progress a quarter faster as a squad pilot.', early: true },
  born: { n: 'Born pilot', d: 'Reaction +1 and Piloting +1 on becoming an Ace.' },
  eye: { n: 'Sharp eye', d: 'Shooting +2 on becoming an Ace.' },
  duelist: { n: 'Duelist', d: 'Melee +2 on becoming an Ace.' },
  gifted: { n: 'Gifted', d: 'Two free stat points on becoming an Ace.' },
  survivor: { n: 'Survivor', d: 'Back from the brink gives two stat points, not one.' },
  hunter: { n: 'Ace hunter', d: 'An enemy ace shot down gives two stat points, not one.' },
  // how they fight
  glass: { n: 'All or nothing', d: 'Attack +1 and defence −1 in every battle.' },
  blaze: { n: 'Burning bright', d: 'Attack +2 in every battle. Much less likely to live through the last great battle.' },
  star: { n: 'Lucky star', d: 'More likely to live through the last great battle.' },
  // people and feelings
  company: { n: 'Easy company', d: 'Makes friends twice as fast.', early: true },
  wing: { n: 'Wingmate', d: 'Attack +1 and defence +1 in a battle flown with a living friend.' },
  loner: { n: 'Lone wolf', d: 'Makes no friends, so never loses one. Attack +1 and defence +1 when no other ace flies with them.' },
  iron: { n: 'Iron heart', d: 'Grief and being shaken never lower their attack or defence.' },
  berserk: { n: 'Berserker', d: 'Rage gives attack +3 and defence −2, not +2 and −1.' },
  memory: { n: 'Long memory', d: 'Feelings last four missions, not two.' },
  // the army around them
  tough: { n: 'Hard to hurt', d: 'Never misses a mission to an injury.' },
  light: { n: 'Light touch', d: 'Repairs to their suit cost half.' },
  volunteer: { n: 'Volunteer', d: 'Flies for half pay.' },
  rich: { n: 'Rich family', d: 'The army starts with 5,000 more funds.', early: true },
};
export const TALENT_KEYS = Object.keys(TALENTS);
/** Missions flown together before two pilots count as friends, and as the closest of wingmates. */
export const FRIEND = 3, CLOSE = 8, MOOD_LASTS = 2, MOOD_LONG = 4, RICH = 5000;
/** Whether the main character has this talent. */
export const gift = (c: Campaign, k: string) => c.lead?.talent === k;
/** What a feeling does in battle for this main character: a Berserker's rage is wilder. */
export const moodOf = (c: Campaign, k: string): { n: string; att: number; def: number } => (k === 'rage' && gift(c, 'berserk') ? { n: MOODS.rage.n, att: 3, def: -2 } : MOODS[k as Mood]);

const blank = (): NonNullable<Lead['n']> => ({ missions: 0, kills: 0, downs: 0, saved: 0, lost: 0 });
/** Fills in what an older save's main character is missing, so every screen can rely on it. */
export function fullLead(c: Campaign): Lead | undefined { const L = c.lead; if (L) { L.bonds ??= {}; L.story ??= []; L.n ??= blank(); } return L; }
export const tell = (c: Campaign, t: string) => { const L = fullLead(c); if (L && !L.end) L.story!.push({ w: c.week, t }); };
export const leadHero = (c: Campaign): Hero | undefined => (c.lead?.id ? c.heroes.find(h => h.id === c.lead!.id) : undefined);
export const leadSquad = (c: Campaign): Squad | undefined => (c.lead && !c.lead.id && c.lead.squad ? c.squads.find(s => s.id === c.lead!.squad) : undefined);

/** A new campaign's main character: an ordinary pilot in one of the starting squads. */
export function newLead(c: Campaign, name: string, variant: VarKey, nature: Nature, talent: string) {
  const s = c.squads.find(q => q.variant === variant) ?? c.squads[0];
  c.lead = { id: '', name: name.trim().slice(0, 24) || 'Rookie', since: c.week, squad: s.id, nature, talent: TALENTS[talent] ? talent : TALENT_KEYS[0], bonds: {}, story: [], n: blank() };
  if (gift(c, 'rich')) c.funds += RICH;
  tell(c, `Joined ${s.name} squad as a recruit pilot`);
}
/** What the main character brings into a battle as attack and defence: the feeling they carry and what their talent adds. `aces` are the aces flying this mission. */
export function leadMods(c: Campaign, aces: string[] = []): { att: number; def: number } {
  const L = c.lead; if (!L) return { att: 0, def: 0 };
  let att = 0, def = 0; const m = L.mood;
  if (m && !(gift(c, 'iron') && (m.k === 'grief' || m.k === 'shaken'))) { const f = moodOf(c, m.k); att += f.att; def += f.def; } // an Iron heart is not slowed by grief
  if (gift(c, 'glass')) { att += 1; def -= 1; }
  if (gift(c, 'blaze')) att += 2;
  const others = aces.filter(id => id !== L.id);
  if (gift(c, 'wing') && others.some(id => { const b = L.bonds?.[id]; return !!b && b.n >= FRIEND && !b.lost; })) { att += 1; def += 1; }
  if (gift(c, 'loner') && !others.length) { att += 1; def += 1; }
  return { att, def };
}
/** In the last story contract the record weighs on whether a main character who is shot down lives: Mercy for, Blood against. */
export const leadFate = (c: Campaign) => { const fx = recordEffects(c); return (fx.mercy - fx.blood) * ECON.fate + (gift(c, 'star') ? 2 : 0) - (gift(c, 'blaze') ? 3 : 0); };
function feel(c: Campaign, k: Mood) { c.lead!.mood = { k, left: gift(c, 'memory') ? MOOD_LONG : MOOD_LASTS }; }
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
  if (N.missions === 1) tell(c, 'Flew their first battle');
  N.kills += asAce ? sum(me.rec.kills) : Math.round(sum(me.rec.kills) / 5);
  if (L.fell) { tell(c, 'Killed in action on the last line'); return; }

  // themselves
  if (asAce) {
    if (me.destroyed) { N.downs++; if (me.spared) { N.saved++; tell(c, 'Took a killing shot and lived. Nobody could say how'); if (nature === 'heart') feel(c, 'shaken'); } else if (N.downs === 1) tell(c, 'Shot down for the first time. The suit was lost, the pilot was not'); }
    for (const id of new Set(me.rec.heroKills)) { const r = c.rivals.find(q => q.id === id); if (r) tell(c, `Shot down the enemy ace ${r.pilot.name}`); }
    const h = leadHero(c);
    if (h && h.pilot.rank >= 5 && snap.rank < 5) tell(c, 'Became a Legend');
  } else if (me.suits === 0) {
    N.lost++; const s = c.squads.find(q => q.id === L.squad);
    tell(c, `${s?.name ?? 'Their'} squad was wiped out. ${L.name} was the only one to walk away`);
    tell(c, nature === 'fire' ? 'They swore the next ones would pay for it' : nature === 'heart' ? 'They kept the names of all four' : 'They wrote down what went wrong and slept');
    feel(c, nature === 'fire' ? 'rage' : nature === 'heart' ? 'grief' : 'resolve');
  }
  for (const k of ECON.lifeKills) if (N.kills >= k && N.kills - (asAce ? sum(me.rec.kills) : Math.round(sum(me.rec.kills) / 5)) < k) tell(c, `Reached ${k} kills`);

  // the ship
  if (res.shipLost[0]) {
    tell(c, 'The mothership was destroyed under them');
    tell(c, nature === 'fire' ? 'They took it as an insult' : nature === 'heart' ? 'It shook them: the ship had been home' : 'They counted what was lost and went back to work');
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
    tell(c, nature === 'fire' ? 'They flew the next sorties in a rage' : nature === 'heart' ? 'They grieved, and held the others closer' : 'They said nothing and flew better');
    feel(c, nature === 'fire' ? 'rage' : nature === 'heart' ? 'grief' : 'resolve');
    // a hot-blooded ace takes it personally: a grudge against the one who did it
    const h = leadHero(c), d = res.duels.find(x => x.lose === f.key && x.kind === 'destroyed'), killer = d && c.rivals.find(r => r.id === d.win && r.status === 'active');
    if (nature === 'fire' && h && killer && !h.pilot.scars.some(s => s.k === 'grudge' && s.vs === killer.id)) { h.pilot.scars.push({ k: 'grudge', vs: killer.id, vsName: killer.pilot.name }); if (h.pilot.scars.length > 4) h.pilot.scars.shift(); }
  }

  // friends made: flying the same contract brings people closer (salvage runs count: there is time to talk)
  const step = (L.talent === 'company' ? 2 : 1) + (grieved && nature === 'heart' ? 1 : 0);
  const near: [string, string][] = [];
  if (!gift(c, 'loner')) for (const u of res.units) if (u.side === 0 && u.type === 'hero' && !u.kia && u.ref !== L.id && snap.heroes[u.ref]) near.push([u.ref, snap.heroes[u.ref]]);
  if (!asAce && !gift(c, 'loner')) { const s = c.squads.find(q => q.id === L.squad); if (s?.elite && !me.eliteKia) near.push([`cmd:${s.id}:${s.elite.name}`, s.elite.name]); }
  for (const [key, name] of near) {
    const b = (B[key] ??= { name, n: 0 }), was = b.n; b.n += step; b.name = name;
    if (was < FRIEND && b.n >= FRIEND) tell(c, `Became friends with ${name}`);
    if (was < CLOSE && b.n >= CLOSE) tell(c, `${name} is now their closest wingmate`);
  }

  // enemies made: someone has sworn to kill them
  for (const r of c.rivals) if (!snap.rivals.has(r.id) && r.avenges && r.pilot.scars.some(s => s.k === 'grudge' && s.vs === L.id)) tell(c, `${r.pilot.name} swore to kill them`);

  // the great battles of the war
  if (m.story) { const which = ['first', 'second', 'last'][Math.min(2, m.story - 1)]; tell(c, `The ${which} great battle of the war was ${res.outcome === 'win' ? 'won' : 'lost'}`); }
}

/** When the week turns: has their story ended? They died, or the war was decided. */
export function lifeWeek(c: Campaign) {
  const L = fullLead(c); if (!L || L.end) return;
  if (L.fell) L.end = { week: c.week, how: 'died' };
  else if (c.over === 'lost') { tell(c, 'Saw the war lost'); L.end = { week: c.week, how: 'lost' }; }
  else if (c.over === 'won' || c.won) { tell(c, 'Saw the war won'); L.end = { week: c.week, how: 'won' }; }
}
/** A squad pilot's promotion: the main character gets their suit, and what their talent promised. */
export function leadPromoted(c: Campaign, h: Hero) {
  const L = fullLead(c)!; L.id = h.id; delete L.squad;
  const st = h.pilot.stats, up = (k: 're' | 'pi' | 'sh' | 'me', n: number) => { st[k] = Math.min(10, st[k] + n); };
  if (L.talent === 'born') { up('re', 1); up('pi', 1); } else if (L.talent === 'eye') up('sh', 2); else if (L.talent === 'duelist') up('me', 2); else if (L.talent === 'gifted') h.pilot.points += 2;
  h.history.push(`Week ${c.week}: the army's main character earned a custom suit`);
  tell(c, `Earned a custom suit and the rank of Ace: a ${LINEAGES[h.suit.lineage].n} frame`);
}
/** The name their story is filed under, from how they fought and what it cost. */
export function lifeTitle(c: Campaign): string {
  const L = fullLead(c); if (!L) return '';
  const fx = recordEffects(c), N = L.n!, friends = Object.values(L.bonds!).filter(b => b.n >= FRIEND), gone = friends.filter(b => b.lost).length;
  if (!L.id) return 'The Rank and File';
  if (fx.lean === 'blood' && N.kills >= 100) return 'The Reaper';
  if (fx.lean === 'mercy' && fx.mercy >= 3) return 'The One Who Spared';
  if (N.saved >= 2 || N.downs >= 5) return 'The Unkillable';
  if (gone >= 2) return 'The Last of the Wing';
  if (friends.length - gone >= 3) return 'The Heart of the Wing';
  return 'The Veteran';
}
