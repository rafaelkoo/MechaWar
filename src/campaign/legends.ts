// The Legends' Arena (main menu): original tribute legends, each flying a suit weaker than yours on paper,
// against the same number of your History Aces. Aces only, no ships. Nothing here touches the campaign save.
import { RNG } from '../core/config';
import type { HeroDef, LegendSpec, Life, Lineage, Stats } from '../core/types';
import type { BattleSetup } from '../sim/battle';
import { genTerrain } from '../sim/terrain';
import { heroDef, newCampaign, newHero } from './state';
import { swarmHero, swarmRoster, type SwarmAce } from './swarm';

export interface Legend {
  id: string; name: string; title: string; /** What they pay tribute to, in plain words (no names). */ tribute: string;
  lineage: Lineage; gen: number; stats: Stats; /** Kind of human (index into `HUMAN.names`). */ human?: number; w1: string; w2: string; bp: string;
  move: string; call: string; /** What the move does, for the menu. */ does: string; col: string; cd: number; first: number; hp: number;
}
/** Added to every legend's listed stats: the one dial for how hard the arena is. */
export const LEG_STAT = -1;
const S = (re: number, pi: number, sh: number, me: number, en: number): Stats => ({ re, pi, sh, me, en, co: 6 });
/** The roster. Stats run past any of yours; suits are older; the move is what they are remembered for. */
const HUMAN_OF: Record<string, number> = {'ghost': 3, 'mask': 3, 'witch': 3, 'saint': 2, 'prophet': 5, 'eye': 0, 'wolf': 1, 'wing': 1, 'moon': 3, 'fist': 0, 'rider': 3, 'knight': 2, 'psycho': 3, 'beast': 3, 'phantom': 2, 'moth': 0, 'mirror': 0, 'raiser': 4};
export const LEGENDS: Legend[] = [
  { id: 'ghost', name: 'Ren Asahi', title: 'the White Ghost', tribute: 'the first war\'s boy prodigy in the white prototype', lineage: 'general', gen: 2, stats: S(22, 18, 20, 16, 18), w1: 'rifle', w2: 'saber', bp: 'shd', move: 'insight', call: 'Flash of insight', does: 'For 6 s nothing hits him, and every shot he fires finds a weak point.', col: '#f8fafc', cd: 20, first: 6, hp: 3.3 },
  { id: 'mask', name: 'Vale Corvin', title: 'the Crimson Mask', tribute: 'the masked rival in red, three times faster', lineage: 'raider', gen: 2, stats: S(20, 22, 17, 19, 17), w1: 'mg', w2: 'axe', bp: 'thr', move: 'comet', call: 'Crimson streak', does: 'For 5 s he moves at 2.4× speed and kicks the first enemy he reaches: two weak-point blows and 2 s stunned.', col: '#f87171', cd: 16, first: 5, hp: 4.6 },
  { id: 'witch', name: 'Sera Linde', title: 'the Fin Witch', tribute: 'the late-war remote-weapon ace', lineage: 'multilock', gen: 4, stats: S(20, 18, 21, 14, 20), w1: 'rifle', w2: 'saber', bp: 'fin', move: 'allrange', call: 'All-range assault', does: 'Every fin pod closes on one enemy at once and fires at its weak points.', col: '#c084fc', cd: 14, first: 8, hp: 3.0 },
  { id: 'saint', name: 'Ash Rayne', title: 'the Winged Saint', tribute: 'the super-coordinator who never takes a hit', lineage: 'multilock', gen: 5, stats: S(21, 20, 20, 17, 19), w1: 'rifle', w2: 'saber', bp: 'vol', move: 'disarm', call: 'Disarming burst', does: 'Fires at up to 6 enemies within 230 m: two weak-point shots each, and their weapons jam for 4 s.', col: '#60a5fa', cd: 18, first: 8, hp: 1.1 },
  { id: 'prophet', name: 'Noa Celes', title: 'the Sword Prophet', tribute: 'the pure-breed innovator with sword bits', lineage: 'blade', gen: 6, stats: S(20, 20, 15, 21, 18), w1: 'saber', w2: 'rifle', bp: 'swd', move: 'quantum', call: 'Quantum leap', does: 'Vanishes and appears behind an enemy within 320 m, then three weak-point slashes.', col: '#34d399', cd: 13, first: 6, hp: 1.3 },
  { id: 'eye', name: 'Dex Harlan', title: 'the Long Eye', tribute: 'the sniper of the four-pilot team', lineage: 'marksman', gen: 4, stats: S(19, 17, 23, 13, 18), w1: 'snp', w2: 'mg', bp: 'bit', move: 'snipe', call: 'Rapid snipe', does: 'Three sniper shots at once, every one at a weak point.', col: '#4ade80', cd: 12, first: 6, hp: 3.0 },
  { id: 'wolf', name: 'Grim Okada', title: 'the Wolf King', tribute: 'the feral machine with the limiter torn out and a tail blade', lineage: 'blade', gen: 6, stats: S(20, 21, 12, 23, 20), w1: 'claw', w2: 'mg', bp: 'tal', move: 'hunt', call: 'Beast hunt', does: 'Releases the limiter, jumps on the weakest enemy within 320 m, three claw blows and two tail strikes.', col: '#fb923c', cd: 18, first: 6, hp: 1.4 },
  { id: 'wing', name: 'Kei Mora', title: 'the Silent Wing', tribute: 'the lone soldier with the buster rifle who self-destructs', lineage: 'marksman', gen: 3, stats: S(20, 19, 21, 18, 20), w1: 'lbc', w2: 'saber', bp: 'thr', move: 'buster', call: 'Twin buster', does: 'A beam 24 m wide and 520 m long, 260 to every enemy in it. Below 12% health he self-destructs: 660 to everything within 60 m.', col: '#fde047', cd: 16, first: 8, hp: 1.9 },
  { id: 'moon', name: 'Jun Arlo', title: 'the Moon Gate', tribute: 'the post-war pilot with the satellite cannon', lineage: 'general', gen: 3, stats: S(19, 18, 21, 15, 20), w1: 'rifle', w2: 'saber', bp: 'thr', move: 'moongate', call: 'Moon gate', does: 'Stands still for 3 s, then one beam 38 m wide and 900 m long: 700 to every enemy in it.', col: '#93c5fd', cd: 35, first: 18, hp: 2.8 },
  { id: 'fist', name: 'Bo Ryuen', title: 'the Burning Fist', tribute: 'the bare-handed martial artist', lineage: 'blade', gen: 2, stats: S(21, 21, 10, 24, 22), w1: 'claw', w2: 'knife', bp: 'thr', move: 'palm', call: 'Burning palm', does: 'Leaps onto an enemy within 220 m and holds it for 2.5 s, burning it down, then a blast.', col: '#f97316', cd: 15, first: 5, hp: 3.9 },
  { id: 'rider', name: 'Lio Vance', title: 'the Wave Rider', tribute: 'the transforming ace who rams through lines', lineage: 'raider', gen: 3, stats: S(21, 22, 17, 18, 18), w1: 'rifle', w2: 'saber', bp: 'thr', move: 'rush', call: 'Wave rush', does: 'Changes form and rams straight through and 80 m past its target: two blows and 1 s stunned for everything on the line.', col: '#38bdf8', cd: 14, first: 6, hp: 3.9 },
  { id: 'knight', name: 'Edric Hale', title: 'the Crimson Knight', tribute: 'the best friend on the other side, with a returning blade', lineage: 'general', gen: 4, stats: S(21, 19, 19, 21, 19), w1: 'saber', w2: 'rifle', bp: 'shd', move: 'boomerang', call: 'Returning blade', does: 'Throws a blade at an enemy within 150 m: it strikes, holds it 1.5 s, and strikes again on the way back.', col: '#ef4444', cd: 11, first: 5, hp: 2.2 },
  { id: 'psycho', name: 'Kai Rowan', title: 'the Psycho Lord', tribute: 'the veteran of the last duel with a psycho-reactive frame', lineage: 'general', gen: 4, stats: S(23, 19, 20, 18, 20), w1: 'rifle', w2: 'saber', bp: 'fin', move: 'psywave', call: 'Psycho wave', does: 'A wave 140 m round: 110 to every enemy, thrown back 60 m, stunned 2 s, their remote pods held back for 8 s.', col: '#a3e635', cd: 18, first: 8, hp: 1.5 },
  { id: 'beast', name: 'Tor Banks', title: 'the Destroy Beast', tribute: 'the unicorn-horned suit that turns into a beast', lineage: 'multilock', gen: 5, stats: S(21, 21, 20, 19, 19), w1: 'rifle', w2: 'saber', bp: 'bit', move: 'beast', call: 'Beast mode', does: 'For 10 s: attack +3, defence +2, 1.4× speed, and every enemy remote pod within 260 m is held back.', col: '#e879f9', cd: 26, first: 6, hp: 1.4 },
  { id: 'phantom', name: 'Dain Kuroda', title: 'the Phantom Wing', tribute: 'the destiny-bound pilot who leaves after-images', lineage: 'blade', gen: 5, stats: S(20, 21, 16, 20, 18), w1: 'saber', w2: 'rifle', bp: 'thr', move: 'phantom', call: 'Phantom dance', does: 'For 4 s nothing hits him; then he appears beside the nearest enemy and strikes with his palm (2.6× a blow).', col: '#fb7185', cd: 16, first: 6, hp: 1.3 },
  { id: 'raiser', name: 'Kaito Rhee', title: 'the Twin Drive', tribute: 'the second-war innovator whose twin-engine suit turns to light', lineage: 'blade', gen: 5, stats: S(21, 21, 18, 21, 19), w1: 'saber', w2: 'rifle', bp: 'thr', move: 'raiser', call: 'Twin drive burst', does: 'For 5 s he moves at 3× speed and every hit that lands finds only light (he reappears aside); every enemy pod within 60 m is torn apart. Then a sword of light 600 m long: 600 to every enemy and every pod on the line.', col: '#4ade80', cd: 24, first: 7, hp: 1.6 },
  { id: 'mirror', name: 'Rook Halden', title: 'the Golden Mirror', tribute: 'the never-say-die natural pilot in a gold mirror-armoured suit', lineage: 'general', gen: 4, stats: S(19, 19, 20, 17, 21), w1: 'rifle', w2: 'saber', bp: 'thr', move: 'mirror', call: 'Mirror armour', does: 'Half the beams fired at him are turned back at the shooter; for 6 s every one is. Solid shells and blades get through.', col: '#fbbf24', cd: 20, first: 6, hp: 4.2 },
  { id: 'moth', name: 'Emil Hartwell', title: 'the Night Moth', tribute: 'the gentle pilot whose old suit hides wings that end civilisations', lineage: 'general', gen: 1, stats: S(21, 20, 18, 18, 23), w1: 'rifle', w2: 'saber', bp: 'thr', move: 'moth', call: 'Night-moth wings', does: 'Silver wings 150 m round for 6 s: every enemy caught cannot fire, its pods are held back, and it burns 45 a second.', col: '#e2e8f0', cd: 30, first: 10, hp: 4.8 },
];
for (const l of LEGENDS) l.human = HUMAN_OF[l.id];
export const LEGEND_BY = Object.fromEntries(LEGENDS.map(l => [l.id, l])) as Record<string, Legend>;

/** Pairs that fight better together, and how. */
export interface Bond { a: string; b: string; name: string; does: string; att: number; def: number; rof: number; spd: number; cdm: number }
export const BONDS: Bond[] = [
  { a: 'ghost', b: 'mask', name: 'Eternal rivals', does: 'attack +2, defence +1', att: 2, def: 1, rof: 1, spd: 1, cdm: 1 },
  { a: 'prophet', b: 'eye', name: 'The four-pilot team', does: 'weapons fire 25% faster', att: 0, def: 0, rof: 1.25, spd: 1, cdm: 1 },
  { a: 'saint', b: 'knight', name: 'Friends across the line', does: 'defence +2, moves 25% sooner', att: 0, def: 2, rof: 1, spd: 1, cdm: 0.75 },
  { a: 'witch', b: 'psycho', name: 'Psycho resonance', does: 'moves 40% sooner', att: 0, def: 0, rof: 1, spd: 1, cdm: 0.6 },
  { a: 'beast', b: 'psycho', name: 'Shared wavelength', does: 'attack +1, defence +1, moves 20% sooner', att: 1, def: 1, rof: 1, spd: 1, cdm: 0.8 },
  { a: 'rider', b: 'mask', name: 'Masked mentor', does: '15% faster, attack +1', att: 1, def: 0, rof: 1, spd: 1.15, cdm: 1 },
  { a: 'phantom', b: 'saint', name: 'Fated duel', does: 'attack +2', att: 2, def: 0, rof: 1, spd: 1, cdm: 1 },
  { a: 'wing', b: 'moon', name: 'After the colony fell', does: 'moves 30% sooner, defence +1', att: 0, def: 1, rof: 1, spd: 1, cdm: 0.7 },
  { a: 'raiser', b: 'eye', name: 'Clear line of fire', does: 'moves 25% sooner, attack +1', att: 1, def: 0, rof: 1, spd: 1, cdm: 0.75 },
  { a: 'wolf', b: 'fist', name: 'Bare-knuckle brothers', does: 'attack +2, 10% faster', att: 2, def: 0, rof: 1, spd: 1.1, cdm: 1 },
];
/** The bonds that hold among these legends. */
export const bondsOf = (ids: string[]) => BONDS.filter(b => ids.includes(b.a) && ids.includes(b.b));

/** A legend as they fly: their suit (older than yours), their move, and any bonds with the others picked. */
export function legendHero(l: Legend, i: number, ids: string[]): HeroDef {
  const st = Object.fromEntries(Object.entries(l.stats).map(([k, v]) => [k, k === 'co' ? v : v + LEG_STAT])) as Stats;
  const c = newCampaign('Arena', 1, 900 + i), h = newHero(c, l.name, 5, st, l.lineage, l.col, false);
  h.suit.gen = l.gen; Object.assign(h.suit.parts, { head: 3, gen: 3, legs: 3, bp: l.bp, w1: l.w1, w1t: 3, w2: l.w2, w2t: 3 });
  h.set.ai = true; h.set.pursuit = 'always';
  const spec: LegendSpec = { id: l.id, move: l.move, call: l.call, col: l.col, cd: l.cd, first: l.first, hp: l.hp, att: 0, def: 0, rof: 1, spd: 1, cdm: 1 };
  for (const b of bondsOf(ids)) if (b.a === l.id || b.b === l.id) { spec.att += b.att; spec.def += b.def; spec.rof *= b.rof; spec.spd *= b.spd; spec.cdm *= b.cdm; }
  return { ...heroDef(h), ref: `leg${i}`, over: 20, legend: spec, aggr: 2, flee: false, human: l.human, hl: 3 };
}
/** A fight: the legends picked against the same number of History Aces. */
export function arenaSetup(lives: Life[], legendIds: string[], aceKeys: string[], seed: number): { setup: BattleSetup; aces: SwarmAce[] } {
  const all = swarmRoster(lives), aces = aceKeys.map(k => all.find(a => a.key === k)).filter((a): a is SwarmAce => !!a);
  const mine = aces.map((a, i) => swarmHero(a, i)), foes = legendIds.map(id => LEGEND_BY[id]).filter(Boolean).map((l, i) => legendHero(l, i, legendIds));
  void new RNG(seed);
  const setup: BattleSetup = { seed, terrain: genTerrain(seed, false), type: 'assault', armies: [{ ship: false, squads: [], heroes: mine }, { ship: false, squads: [], heroes: foes }], fx: true, cmdAI: [false, true], smart: [true, true], stance: ['allout', 'allout'], arena: true };
  return { setup, aces };
}
