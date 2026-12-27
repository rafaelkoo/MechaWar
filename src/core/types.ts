// Shared types for the simulation and the campaign.
export type Side = 0 | 1 | 2; // 0 the player, 1 the enemy army, 2 the third force (aces only: no ship, no squads, it fights both)
export type Role = 'assault' | 'melee' | 'heavy' | 'sniper' | 'artillery' | 'support' | 'ace';
export type Method = 'melee' | 'rifle' | 'sniper' | 'artillery';
export type Lineage = 'general' | 'blade' | 'marksman' | 'raider' | 'fortress' | 'multilock';
export type VarKey = 'A' | 'M' | 'H' | 'S' | 'B' | 'T';
export type Stance = 'advance' | 'hold' | 'fallback' | 'protect' | 'objective' | 'allout';
export type Pursuit = 'ask' | 'judge' | 'always' | 'never';
export type MType = 'assault' | 'capture' | 'hold' | 'hunt' | 'scrap' | 'story' | 'skirmish' | 'swarm';

export interface Stats { re: number; pi: number; sh: number; me: number; en: number; co: number }

export interface Weapon {
  id: string; n: string; dmg: number; rof: number; att: number; prec: number; rng: number; min?: number;
  ammo: number; heat: number; method: Method; melee?: boolean; blast?: number; still?: boolean; ap?: number;
  salvo?: number; indirect?: boolean; lock?: boolean; focus?: number;
  /** Needs both hands; and how many suits of a squad one swing cuts. */ two?: boolean; cleave?: number;
  /** A beam weapon (a mirror armour can turn it back), and a weapon that hits an area (an Innovator at the top of their specialty takes half from it). */ beam?: boolean; area?: boolean;
  /** Remote weapons: how many pods fly out. Each pod fires from where it is, so its hits come from the side or behind and pass a front shield. */ pods?: number;
  /** Every so many seconds all pods fire one heavy volley at a single target. */ volley?: number;
  /** Full damage up to this many metres, falling to `FAR_SHOT` of it at the end of the range. */ near?: number;
  /** Dash-through strikes with it do this many times the damage. */ charge?: number;
  /** Chance that a hit wrecks an arm (and the weapon in it), whatever it was aimed at. */ maim?: number;
  /** Two barrels: every shot also goes to a second enemy in range, or at half strength to the same one. */ split?: boolean;
  /** What is special about it, in one line for the Hangar. */ d?: string;
  /** A hit holds the target in place for this many seconds. */ snare?: number;
  /** One shot per pod: the pod is spent. */ spend?: boolean;
  /** The beam goes on past the target: every enemy this many metres either side of the line, out to the weapon's range, is hit too. */ pierce?: number; col: string; wt: number; en: number; price: number; fixed?: number;
}

/* ---------- campaign ---------- */
export interface Scar { k: 'adapted' | 'augmented' | 'grudge' | 'fear'; method?: Method; vs?: string; vsName?: string }
export interface Profile {
  dmg: Record<Method, number>; flank: number; total: number; dodged: number; shotAt: number; taken: number;
  weak: number; hits: number; battles: number; lowHp: number; heroKills: number; lock?: number;
}
export interface Pilot {
  /** What kind of human the pilot is (index into `HUMAN.names`), the level of the type's specialty, and a Natural's spare share of extra points. */ human?: number; hl?: number; gritAcc?: number;
  id: string; name: string; rank: number; path: 'ace' | 'elite' | null; xp: number; killXP: number; survXP: number;
  stats: Stats; points: number; traits: string[]; profile: Profile; scars: Scar[];
  triumphs: Partial<Record<Method, number>>; triumphCount: number; injured: number; kills: number; earned: number; grow: Stats;
  /** Deeds that earned a free stat point, and how many times each (see FEATS). */
  feats?: Record<string, number>;
}
export interface SuitParts { head: number; gen: number; legs: number; bp: string; w1: string; w1t: number; w2: string; w2t: number; /** The melee slot (a knife when not set). */ wm?: string; wmt?: number }
export interface Suit {
  lineage: Lineage; gen: number; parts: SuitParts; hpPct: number; repair: number; tunedFor: string; col: string;
  pending: { lineage: Lineage; gen: number; weeks: number } | null;
  /** Gen 8+: the suit's own traits (`SUIT_TRAITS`), and the week they were last drawn again. */ traits?: string[]; traitWeek?: number;
}
export interface HeroSettings { ai: boolean; aggr: number; pursuit: Pursuit; held: boolean }
export interface Hero { id: string; pilot: Pilot; suit: Suit; set: HeroSettings; rival: boolean; status: 'active' | 'dead'; scouted: boolean; last: string; history: string[];
  /** Set on an enemy ace who took the field to avenge another: who died, what they were to each other, who killed them and when. */
  avenges?: { name: string; rel: string; by: string; week: number; unit?: string };
  /** Flies for the third force: turns up in other people's battles and attacks both sides. */
  third?: boolean;
  /** One talent the main character taught this ace, as their closest wingmate. */
  learned?: string }
export interface Squad {
  id: string; name: string; variant: VarKey; suits: number; xp: number; rank: number; starXP: number; starKill: number;
  elite: Commander | null; kills: number; ai: boolean; aggr: number; gains: (keyof Stats)[]; grow: Stats;
}
export type Loot = { k: 'junk'; v: number } | { k: 'part'; id: string } | { k: 'cash'; v: number } | { k: 'proto'; lineage: Lineage } | { k: 'spare' };
/** A squad's commander. `co` sets the size of the command aura. Commanders grow: `lvl` 0–3 from `xp`, each level adds 1 to `co` and one squad stat (`gains`). */
export interface Commander { name: string; co: number; lvl?: number; xp?: number; gains?: (keyof Stats)[] }
export interface EnemySquadPlan { variant: VarKey; rank: number; elite?: boolean; gen?: number }
export interface Mission {
  id: string; seed: number; type: MType; diff: number; pay: number; name: string; desc: string; intel: number;
  squads: EnemySquadPlan[]; rivals: string[]; hunt?: string; story?: number;
  /** Why this battle happens, from the story script (filled in, English), and its line id. */
  reason?: string; reasonId?: string;
  /** Arbiters: a three-way battle (objective, coalition, the second army), the bloc it hits, whether it is the main-story intervention, and the final battle's ending. */
  three?: { obj: { k: 'quota' | 'flagship' | 'pacify' | 'clear'; n?: number; target?: Side }; coalition: boolean; squads: EnemySquadPlan[] }; arbT?: 'A' | 'B' | 'both' | 'coalition' | 'superpower'; arbMain?: boolean; arbEnd?: 'ceasefire' | 'hegemony' | 'coalition';
  /** Third-force aces expected to break into this battle. */
  third?: string[];
  piles?: Loot[]; event?: 'none' | 'scavengers' | 'ambush' | 'turrets'; area?: number;
  /** What winning this contract gives on top of its pay. `tier` 0 to 2 follows the stars: common, rare, legendary. */
  loot?: { k: 'funds' | 'part' | 'talent'; tier: number };
  /** The battle that decides the war. It comes when the run's contracts are done. */
  final?: boolean;
}
/** A finished life, as it is kept for the lives that follow: in the campaign while a run lasts, and outside it between runs. `aces` are the aces who flew with them at the end. */
export interface Life {
  /** The main character's kind of human (a successor keeps it). */ type?: number;
  id: string; name: string; title: string; how: string; week: number; nature: string; talents: Record<string, number>; story: { w: number; t: string }[]; kills: number; missions: number; life: number; commander: string;
  suit?: { lineage: Lineage; gen: number }; aces?: { name: string; rank: number; lineage: Lineage; gen: number; stats: Stats; learned?: string; parts?: SuitParts; human?: number; hl?: number }[];
  /** The main character as a pilot when the life ended (alive, or at the moment they were killed), for the swarm battle. */
  pilot?: PilotSnap;
  /** Their fight reviews. Hidden from the History list and the special modes when `hidden`. */ fights?: Fight[]; hidden?: boolean;
  /** The squad they started in, the side they fought for and the war level (History filters). */ origin?: VarKey; faction?: number; war?: number;
  /** If this life became a past character's student during their run. */
  mentor?: { id: string; name: string; co: number };
}
/** One battle as the main character lived it: week, mission, the moments in order and how they fought. */
export interface Fight { w: number; m: string; lines: string[]; style?: string; weapon?: string }
export interface PilotSnap { rank: number; stats: Stats; lineage: Lineage; gen: number; parts: SuitParts; human?: number; hl?: number }
/** A choice waiting for the player at the base: a talent for the main character, a wingmate lesson, or an old legend offering to become their teacher. */
export type Pick =
  | { kind: 'talent'; keys: string[]; tier: number }
  | { kind: 'teach'; hero: string; keys: string[] }
  | { kind: 'prisoner'; hero: Hero; week: number }
  | { kind: 'turn'; text: string; ev: 'trigger' | 'fallback'; who?: string }
  | { kind: 'mentor'; lifeId: string; name: string; title: string; co: number; maxLv: number; keys: { k: string; lv: number }[] };
export interface ShopItem { id: string; price: number }
/** An offer waiting for the player: a squad's best pilot earned a promotion, or (`join`) someone from the other side asks to fly for you. */
export interface Promotion { squadId: string; name: string; path: 'ace' | 'elite'; lineage: Lineage; join?: { rel: string; unit: string; week: number }; lead?: boolean }
export interface WeekLog { week: number; lines: string[]; net: number }
/**
 * The main character. `id` is their ace's id, or '' while they are still an ordinary pilot in the squad `squad`.
 * `nature` decides what a loss does to them, `mood` is the feeling they carry into the next missions, `bonds` counts the missions flown with each friend
 * (`lost` is the week that friend died), `story` is their life as the campaign wrote it, `end` is set when it is over.
 */
export interface Lead { /** The squad type they started in. */ origin?: VarKey; /** How they fight now, worked out from their story after every battle; `path` once the one big turn has happened. */ intent?: 'disable' | 'kill' | 'any'; path?: 'disable' | 'kill';
  /** The one big turn: `turned` once it has been offered and taken, `fore` once it was foreshadowed, `turnNew` until the first sortie after it. */ turned?: boolean; fore?: boolean; turnNew?: boolean;
  /** The main character's kind of human, picked when they were made (index into `HUMAN.names`). */ type?: number;
  id: string; name: string; since: number; fell?: number; squad?: string; nature?: string; talent?: string;
  /** Talents held, by level (1 to 3). `talent` is the single talent of saves from before talents could be gathered. `life` counts the lives of this line, `heirOf` names the one before. */
  talents?: Record<string, number>; life?: number; heirOf?: string;
  /** `last`: the custom suit they flew, kept when they are killed. `suit`: the successor machine promised to them, built in the same style and generation as their predecessor's. */
  last?: { lineage: Lineage; gen: number }; suit?: { lineage: Lineage; gen: number }; /** The main character as a pilot at the moment they were killed. */ lastPilot?: PilotSnap;
  bonds?: Record<string, { name: string; n: number; lost?: number }>; mood?: { k: string; left: number }; story?: { w: number; t: string }[];
  mentor?: { id: string; name: string; co: number };
  /** Fight reviews: their moments in each battle (last 30). */ fights?: Fight[];
  n?: { missions: number; kills: number; downs: number; saved: number; lost: number; /** enemies who surrendered in their battles, enemy aces they shot down */ caught?: number; aces?: number }; end?: { week: number; how: 'died' | 'won' | 'lost'; seen?: boolean };
}
export interface Campaign {
  /** The commander's directive: the order AI-controlled units start each battle on. 'mission' (the default) picks it from the mission type. Salvage runs always start on the salvage. */
  order?: Stance | 'mission';
  v: number; seed: number; rng: number; name: string; faction: Side; week: number; funds: number; hq: number;
  squads: Squad[]; heroes: Hero[]; rivals: Hero[]; inv: Record<string, number>; shop: ShopItem[]; board: Mission[];
  blueprints: Lineage[]; bpOffer: Lineage | null; pending: Promotion[]; log: WeekLog[]; memorial: string[];
  scrapStreak: number; scrapArea: number; pity: number; protos: number; storyDone: number; nid: number; won: boolean; rep: number; gens: Record<VarKey, number>; research: { variant: VarKey; gen: number; weeks: number } | null; easy: boolean;
  /** The war level this campaign is fought at: 0 is the ordinary war. See WAR in config. */
  war?: number;
  /** The mothership's parts, Mk 1 to 3 each. */
  ship?: Record<import('./config').ShipKey, number>;
  /** Enemy suits taken after won battles and not yet dealt with, by `variant:generation`; and how many of each the lab has studied so far. */
  captured?: Record<string, number>; study?: Record<string, number>;
  /** The main character: one ace the player names. Cannot be killed before the last story contract. `fell` is the week they died. */
  lead?: Lead;
  /** The war record: what the way you fight adds up to. Blood and Mercy steer who comes after you and who comes over; `met` and `hunted` are the third force breaking into your battles and its aces you shot down. */
  record?: { blood: number; mercy: number; met: number; hunted: number };
  /** The Arbiters (the playable third side): world balance (+ = the second bloc ahead), hostility towards you, main-story interventions won. */
  arb?: { balance: number; hostility: number; main: number };
  /** The story script's state: the war's premise, the line ids used this run, those seen in the last runs, the sides' names. */
  story?: { premise: string; used: string[]; seen: string[]; ours?: string; foe?: string; villain?: string; open?: string;
    /** The main villain once locked (story/villain.ts): which rival, what kind, clashes since, how it ended. `clash` counts battles each enemy ace shared with the main character. */
    vil?: { id: string; arch: 'avenger' | 'mirror' | 'zealot'; met: number; fate?: 'killed' | 'captured' | 'escaped' }; clash?: Record<string, number> };
  /** Set when the final battle has been fought. `settled`: the run's points have been paid out and its lives filed. */
  over?: 'won' | 'lost'; settled?: boolean;
  /** Set when the run's contracts are done: only the final battle is left. */
  final?: boolean;
  /** A run: `len` contracts, then the final battle. `done` counts the contracts taken, `won` the ones won. */
  run?: { done: number; len: number; won: number };
  /** The upgrades bought between runs, as they stood when this run began (see campaign/meta.ts). */
  meta?: Record<string, number>;
  /** Main characters of this run who were killed before the one who carries on. */
  past?: Life[];
  /** Choices waiting at the base (see Pick). */
  picks?: Pick[];
  /** The shop's weapon research, copied from the browser's upgrade save at the start and raised as parts are sold. */ wres?: Record<string, number>;
  /** Fused talents made in this campaign (kept in the browser's upgrade save too, so a recipe once found stays shown), and the ones not yet announced. */ fused?: string[]; fuseNew?: string[];
}

/* ---------- battle setup / result ---------- */
export interface WSpec { id: string; tier: number }
export interface HeroSpec {
  hp: number; arm: number; tier: number; mob: number; walk: number; boost: number; sight: number; weapons: WSpec[]; /** How many of `weapons` are held in the hands (the two hand slots and the melee slot); the rest are on the backpack. */ hands?: number;
  /** Gen 8+ suit traits (`SUIT_TRAITS`). */ traits?: string[];
  attMod: number; defMod: number; shield: boolean; /** Fin barrier pods: they shoot, and close into a barrier when the suit is hit hard. */ fin?: boolean; /** A wide-area backpack weapon fired by button or by the AI. */ wide?: 'map' | 'sat'; /** The shield covers every side, not only the front. */ shieldAll?: boolean; /** Gen 6 and later: the Limiter release. */ limiter?: boolean; /** The suit's generation: later systems (Gen 7 to 10) follow it. */ sgen?: number; selfRepair: number; ability: string | null; abLvl: number; lockB: number;
  value: number; weight: number; wl: number; energy: number; budget: number; req: number; deficit: number; ok: boolean;
}
export interface SquadDef { ref: string; name: string; variant: VarKey; suits: number; rank: number; /** Highest level and stat limit this squad can reach (more with the Veteran cadre). */ maxRank?: number; statCap?: number; elite?: Commander | null; ai: boolean; aggr: number; gen?: number; xp?: number; gains?: (keyof Stats)[]; grow?: Stats; x?: number; y?: number; /** A unit of the swarm: light, fast, never breaks. */ swarm?: boolean }
/** A legend of the Legends' Arena: their signature move and what makes them more than their suit. */
export interface LegendSpec {
  id: string; move: string; /** The move's name, called out on the field. */ call: string; col: string; /** Seconds between moves, and before the first. */ cd: number; first: number;
  /** Suit health ×, attack and defence added, fire rate ×, move speed ×, cooldown × (bond buffs land here too). */ hp: number; att: number; def: number; rof: number; spd: number; cdm: number;
}
/** Talent effects carried into a battle: suit health, speed and fire rate up by a share; weak-point chance; attack for the first 20 s; attack and defence below 30% health; health back a second (share of the most); attack against aces; heat built up less by a share. */
export interface Tal { hp?: number; spd?: number; rof?: number; weak?: number; open?: number; lastA?: number; lastD?: number; regen?: number; aceAtt?: number; heat?: number }
export interface HeroDef {
  /** A legend of the Legends' Arena. */ legend?: LegendSpec;
  /** What kind of human the pilot is (an index into `HUMAN.names`); by Reaction when not set. `hl`: the level of their type's specialty (1 to 3). */ human?: number; hl?: number;
  /** How far above the usual stat limit (10, Legend 14 for yours) this pilot can grow: Beyond the limit. */ over?: number;
  ref: string; name: string; rank: number; stats: Stats; spec: HeroSpec; traits: string[]; adapted: Method[]; grudge: string[]; fear: string[];
  tri: Partial<Record<Method, number>>; ai: boolean; aggr: number; pursuit: Pursuit; rival: boolean; held: boolean; col: string; aura: boolean; look: string;
  hpPct: number; xp?: number; grow?: Stats; x?: number; y?: number;
  /** The main character's upgrade bought between runs: squad fire cannot hit them while their Focus is above this share. 0 = none. */
  evade?: number;
  /** Leaves the battle when badly hurt, having no ship to go back to (third-force aces, whichever side they are fought as). */
  flee?: boolean;
  /** What the main character's talents do in a battle (shares: 0.1 = 10%). */
  tal?: Tal;
  /** Where this pilot aims a weak-point hit, from their story: limbs and head only, the cockpit, or wherever. And whether they would rather blow themselves up than surrender. */ intent?: 'disable' | 'kill' | 'any'; fanatic?: boolean; /** The main character on the fuse-cutter's path: whatever they disable can no longer blow itself up. */ defuse?: boolean; /** The main character (fight review). */ star?: boolean;
  /** Added to the roll that decides whether a pilot gets out of a destroyed suit alive (the main character in the last story contract). */
  fate?: number;
}
export interface ArmyDef { squads: SquadDef[]; heroes: HeroDef[]; ship: boolean; turrets?: [number, number][]; /** The mothership's parts, as a spec; without it the ship is the standard one. */ shipSpec?: import('./config').ShipSpec }
export interface Rec {
  kills: number[]; killXP: number; assistXP: number; taken: number; dmg: Record<Method, number>; flank: number; total: number;
  hits: number; weak: number; dodged: number; shotAt: number; minHp: number; lost: number; heroKills: string[]; part: boolean; jams?: number; lock?: number; guarded?: number;
}
export interface UnitResult {
  ref: string; side: Side; type: 'sq' | 'hero'; name: string; suits: number; hpPct: number; destroyed: boolean; kia: boolean; ejected: boolean;
  /** Gave up with nothing left to fight with, or blew itself up. Parts broken (aces). */ surr?: boolean; blew?: boolean; broke?: string[];
  crashed: boolean; injured: boolean; fled: boolean; eliteKia: boolean; rec: Rec; maxHp: number; lastM: Method; kind: string; withdrew: boolean; pulled?: boolean; gone?: boolean; morale?: number; gen?: number; downBy?: Side; rank: number; ups: (keyof Stats)[]; grow: Stats;
}
export interface Duel { win: string; lose: string; method: Method; kind: 'destroyed' | 'drove' }
export interface BattleResult {
  /** A three-way battle's objective: what it was and how far it got. */ obj?: { k: string; done: number; need: number };
  /** The main character's big moments (seconds into the battle, kind, who, which weapon). */ hl?: { t: number; ev: string; enemy?: string; weapon?: string; mate?: string }[];
  /** A disabled enemy blew itself up and hit one of your units (who disabled it, who it was, who it hit). */ turn?: { by: string; enemy: string; hit: string };
  outcome: 'win' | 'lose' | 'retreat' | 'draw'; why: string; t: number; units: UnitResult[]; duels: Duel[]; banked: Loot[];
  score: [number, number]; shipLost: [boolean, boolean]; shipHp?: [number, number]; swept?: boolean;
}
