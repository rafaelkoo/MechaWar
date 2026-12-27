// App shell: menu, base (missions, army, hangar, factory, rivals, log), briefing, battle, report.
import { spriteUrl } from './ui/sprites';
import { layered } from './ui/layers';
import { install, installed, offline, startOffline, useUpdate } from './ui/offline';
import './ui/style.css';
declare const __APP_VERSION__: string;
declare const __BUILD_SHA__: string;
const APP_VER = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.069';
const BUILD_SHA = typeof __BUILD_SHA__ !== 'undefined' ? __BUILD_SHA__ : 'dev';
import { mkName, WRES, SUIT_TRAITS, TRAIT_ROLL, traitCount, HUMAN, humanOf, BACKPACKS, CMD_XP, ECON, FACTIONS, GEN, LINEAGES, LINEAGE_KEYS, PARTS, PROMOTE_XP, RULES, SWARM, SWEEP, INFECT, SHIP_KEYS, SHIP_NAMES, SHIP_PARTS, SHIP_RULES, type ShipKey, WAR, GEN_MAX, LIMITER, OVERDRIVE, odOf, NEURAL, AWAKEN, RESONANCE, WEAPONS, WEAPON_TIER, METHOD_NAMES, RANK_NAMES, RANK_XP, RNG, SQUAD_RANK_NAMES, SQUAD_RANK_XP, STAT_KEYS, STAT_NAMES, TRAITS, TRIUMPH_STEP, VARIANTS, VAR_KEYS, FIN, MAP, SAT, SQ_GEN_MAX } from './core/config';
import type { Stance, ArmyDef, BattleResult, Campaign, Fight, Hero, Lineage, Method, Mission, Pilot, Pursuit, Side, Squad, SquadDef, Stats, VarKey } from './core/types';
import { prisoner, fixHands, handTied, rollTraits, restyle, takeFitNote, upgradeGen, NEW_SUIT_COST, REFIT_COST, RETUNE_COST, Slot, buildGen3, buyBlueprint, buyItem, buySquad, disband, flagships, gen2Ready, hqCost, partOptions, promote, joinSquad, setLead, refill, refillCost, refit, retune, capKey, capValue, sellCaptured, spareCaptured, studyBlock, studyCaptured, sellItem, setPart, spendPoint, startResearch, upgradeGen2, upgradeHQ, buyShipPart } from './campaign/actions';
import { FRIEND, Life, NATURES, Nature, RARITY, FUSED, TALENTS, TALENT_CAP, TALENT_KEYS, acceptMentor, fullLead, gainTalent, gift, inherit, leadHero, leadSquad, lifeRecord, lifeTitle, maybeOfferMentor, moodOf, newLead, teach } from './campaign/life';
import { lootPartText, Selection, TYPE_NAMES, buildSetup, genBoard, lastStory, stars, storyNote, tooEasy } from './campaign/missions';
import { aceParts, swarmRoster, swarmSetup } from './campaign/swarm';
import { leadLevel, pathLines, takePath } from './campaign/life';
import { BONDS, LEGENDS, LEGEND_BY, LEG_STAT, arenaSetup, bondsOf } from './campaign/legends';
import { gearArt, hangarArt, legendArt } from './ui/art';
import { floorText } from './ui/floor';
import { RUN_PTS, runSoFar, SQ_NEW, GEN_NEW, META, META_KEYS, MetaSave, ORIGINS, blankMeta, buyMeta, runPoints, settleRun, warLock, warOpens, warText } from './campaign/meta';
import { FEATS, Report, UnitLine, aceWage, applyResult, endWeek, lineageOf, weeklyCost } from './campaign/postbattle';
import { warMul, shipOf, shipRepair, shipUpkeep, genCeil, heroDef, heroReady, pilotName, recordEffects, itemName, itemPrice, load, newCampaign, parse, save, suitLocks, suitSpec, suitTraits, wipe, sqTop, statCap } from './campaign/state';
import { createBattle, LEG_LIMIT, type Objective } from './sim/battle';
import { genTerrain } from './sim/terrain';
import { mountBattle } from './ui/battle';
import { esc, money } from './ui/dom';
import { STAT_LABEL, squadStats } from './core/levels';

import { SLOT_ICON, fieldPreview, missionSpot, suitFigure, theatre, suitOverlay, shipFigure } from './ui/screens';
import { getLang, initI18n, setNames, toggleLang } from './ui/i18n';
import { pickLine, sides, storyOf } from './story/deck';
import { ARB, arbStart, blocs } from './campaign/arbiter';
import { finalTalk } from './story/villain';
import { SECTORS } from './story/script';
import { hideTip, initTips } from './ui/tips';
import { sprite } from './ui/sprites';
const root = document.getElementById('app')!;
/* Light / dark: follows the system until the player picks one; the choice is remembered in this browser. */
const themeNow = () => document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
try { const t = localStorage.getItem('mechawar.theme'); if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; } catch { /* no storage: follow the system */ }
function flipTheme() { const t = themeNow() === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('mechawar.theme', t); } catch { /* not remembered */ } }
const themeBtn = () => `<button data-a="theme" data-v="" title="Switch between light and dark">${themeNow() === 'dark' ? 'Light' : 'Dark'}</button>`;
const langBtn = () => `<button data-a="lang" data-v="" lang="${getLang() === 'zh' ? 'en' : 'zh-Hant'}" title="Switch language">${getLang() === 'zh' ? 'EN' : '中文'}</button>`;
initI18n(root); initTips();
type Screen = 'menu' | 'base' | 'brief' | 'battle' | 'report' | 'ending';
const S = { heir: null as Life | null, heirOn: true, heirFor: '', heirTalents: {} as Record<string, number>, heirName: '', cname: 'Commander', lname: '', sours: '', sfoe: '', svil: '', hf: { gen: '', frame: '', origin: '', type: '', hidden: false }, lifeSel: '', hdel: '', origin: 'A' as VarKey, nature: 'fire' as Nature, talents: [] as string[], talent: '', leadAsk: '', c: null as Campaign | null, screen: 'menu' as Screen, tab: 'missions', mission: null as Mission | null, sel: { squads: [], heroes: [] } as Selection, report: null as Report | null,
  toast: '', unmount: null as null | (() => void), faction: 0 as Side, showImport: false, showExport: false, delSure: '' as '' | 'camp' | 'all', easy: false, war: -1, msel: '', hsel: '', slot: '', usel: '', fsel: 'build', rsel: '', lsel: '', menu: '', htype: 0, arL: [] as string[], arA: [] as string[], arOpen: '', fuseOpen: false };
const TABS: [string, string][] = [['missions', 'Missions'], ['army', 'Army'], ['hangar', 'Hangar'], ['factory', 'Factory & shop'], ['rivals', 'Rivals'], ['log', 'Log']];
const tag = (s: string, cls = '') => `<span class="tag ${cls}">${esc(s)}</span>`;
const btn = (a: string, v: string, label: string, cls = '', dis = false, title = '') => `<button data-a="${a}" data-v="${esc(v)}" class="${cls}" ${dis ? 'disabled' : ''} ${title ? `title="${esc(title)}"` : ''}>${label}</button>`;
/* ---------- information shown on hover, keyboard focus or press-and-hold (see ui/tips.ts): heading, then one line per effect ---------- */
const tipAttr = (t: string) => ` data-tip="${esc(t)}" tabindex="0"`;
const tagT = (s: string, tip: string, cls = '') => `<span class="tag ${cls}"${tipAttr(tip)}>${esc(s)}</span>`;
/** A talent as a tag: its name and level, with what it does at that level on hover or hold. Rarity is written out, not only coloured. */
const talentTag = (k: string, lv: number) => { const T = TALENTS[k]; return T ? tagT(T.max > 1 ? `${T.n} · Lv ${lv}` : T.n, `${T.n}\n${RARITY[T.r]}${T.max > 1 ? `, level ${lv} of ${T.max}` : ''}\n${T.d(lv)}`, T.r >= 2 ? 'y' : T.r === 1 ? 'g' : '') : ''; };
/** Finished lives are kept outside the campaign save, so the next campaign can follow on from them. */
const LEGACY = 'mechawar.legacy';
/** The kinds of human the main character can be made: Natural, and each one unlocked. */
function typesOpen(): number[] { const u = loadMeta().up; return [0, 1, 2, 3, 4, 5].filter(i => !i || (u[`ty${i}`] ?? 0) > 0); }
function legacy(): Life[] { try { const a = JSON.parse(localStorage.getItem(LEGACY) ?? '[]'); return Array.isArray(a) ? a.filter(x => x && x.name && x.talents) : []; } catch { return []; } }
function keepLife(l: Life) { const all = legacy().filter(x => x.id !== l.id); all.push(l); saveLives(all); }
/** Past lives that still take part: the next life, teachers, the Swarm and the Arena. Hidden ones only show on the History page. */
const fielded = () => legacy().filter(l => !l.hidden);
function saveLives(all: Life[]) { try { localStorage.setItem(LEGACY, JSON.stringify(all.slice(-LIVES_MAX))); } catch { /* not remembered */ } }
const LIVES_MAX = 60;
/** Points and upgrades that last between runs, kept in the browser beside the finished lives. */
const METAKEY = 'mechawar.meta';
function loadMeta(): MetaSave { try { const m = JSON.parse(localStorage.getItem(METAKEY) ?? 'null'); return m && typeof m.pts === 'number' && m.up ? m : blankMeta(); } catch { return blankMeta(); } }
function saveMeta(m: MetaSave) { try { localStorage.setItem(METAKEY, JSON.stringify(m)); } catch { /* not remembered */ } }
/** A finished run pays its points once, and files every main character it had (with the aces who were there at the end). */
function settle(c: Campaign) {
  if (!c.over || c.settled) return;
  const m = loadMeta(); settleRun(m, c); saveMeta(m);
  for (const l of c.past ?? []) keepLife(l);
  const last = lifeRecord(c); if (last) keepLife(last);
  c.settled = true; save(c);
}
/** Stars as text: drawn out up to five, as a number past that so a row stays short. */
const starText = (n: number) => (n <= 5 ? '★'.repeat(n) : `★${n}`);
const LOOT_SHORT = { funds: 'Funds', part: 'Part', talent: 'Talent' };
/** What winning a contract gives on top of its pay, in words. */
function lootText(m: Mission, c?: Campaign | null): string {
  const l = m.loot; if (!l) return '';
  return l.k === 'funds' ? `${money(Math.round(ECON.lootFunds[l.tier] * (c ? warMul(c) : 1)))} more in funds` : l.k === 'part' ? (c ? lootPartText(c, l.tier) : ['A Mk II part', 'A Mk III part', 'Two Mk III parts'][l.tier]) : `A talent for the main character: ${RARITY[l.tier]} at best`;
}
const STAT_TIP: Record<keyof Stats, string> = {
  re: 'Reaction\nDefence score: makes this pilot harder to hit.\nHalf of it also guards the weak points.\nSets how many targets lock-on weapons hold at once: half of it, rounded up.',
  pi: 'Piloting\nBetter odds when ejecting and on emergency landings.',
  sh: 'Shooting\nAttack score and weak-point aim with ranged weapons.',
  me: 'Melee\nAttack score and weak-point aim with melee weapons.',
  en: 'Endurance\nFocus: 10 for each point.\nAbove 5, Focus comes back faster.\nLock-on weapons spend Focus for every target after the first.',
  co: 'Command\nFor a squad commander: how far their command reaches.',
};
const LOCK_TIP = `Target locks\nHow many enemies this suit's lock-on weapons work on at once.\nHalf the pilot's Reaction, rounded up. A Multi-lock frame adds 2, and 1 more for each generation.\nEvery lock after the first spends Focus each time the weapon fires; a Multi-lock frame halves that cost.\nLock-on weapons stop spending when Focus is down to ${Math.round(RULES.lockKeep * 100)}%.`;
const SQ_TIP: Record<keyof Stats, string> = { ...STAT_TIP, sh: 'Shooting\nAttack score and weak-point aim with ranged weapons.', re: 'Reaction\nDefence score: makes the squad harder to hit.\nHalf of it also guards the weak points.', en: 'Toughness\n+6% suit HP for each point.' };
const triumphTip = (m: Method, n: number) => [`${TRIUMPH_STEP[n]} ${METHOD_NAMES[m]}`, 'Earned by beating enemy aces with this kind of weapon.', 'These weapons: +15% damage and +1 attack score.',
  ...(n >= 2 ? ['Tailor-made: +2 weak-point aim.', ...(m === 'sniper' ? ['Tailor-made: +6 attack score on the first shot from a quiet gun.'] : m === 'artillery' ? ['Tailor-made: +1 more attack score.'] : [])] : []),
  ...(n >= 3 ? [m === 'melee' ? 'Mastered: +2 Melee for the pilot.' : 'Mastered: +2 Shooting for the pilot.'] : [])].join('\n');
const scarTip = (q: Pilot['scars'][number]) => q.k === 'adapted' ? `Adapted vs ${METHOD_NAMES[q.method!]}\n+2 defence score against this kind of weapon.`
  : q.k === 'augmented' ? 'Augmented\nReaction +2, Endurance −2. Already counted in the stats.'
  : q.k === 'grudge' ? `Grudge: ${q.vsName}\n+2 attack score against this pilot.\nGoes for them first and always gives chase.`
  : `Fears ${q.vsName}\n−3 attack and −3 defence within 60 m of this pilot.\nWill not chase them and pulls back sooner.`;
/** What a frame is for: its numbers, the fighting style it is offered to, its ability, and the weapons and pilot stats that suit it. */
const frameTip = (l: Lineage): string => {
  const f = LINEAGES[l], wn = (id: string) => WEAPONS[id].n, nums = `HP ${f.hp}, armour ${f.arm}, mobility ${f.mob}. Needs Piloting ${f.req}.`;
  const body: Record<Lineage, string[]> = {
    general: [`All-rounder: ${nums}`, 'Given when a pilot has no clear style yet. No ability.', 'Any weapon works. Pilot stats: whatever the weapons use.'],
    blade: [`Light and fast: ${nums}`, 'Offered to pilots who do half or more of their damage in melee.', 'Dash strike (from Gen 2): jumps to an enemy within 40 m and strikes at +3 attack.', `Weapons: ${wn('saber')} or ${wn('axe')}. Pilot stats: Melee first, then Reaction.`],
    marksman: [`Long sight, ${f.sight} m: ${nums}`, 'Offered to pilots who do half or more of their damage by sniping.', 'Overwatch (from Gen 2): for 12 s, +3 ranged attack and range ×1.5.', `Weapons: ${wn('snp')}. Pilot stats: Shooting first.`],
    raider: [`Fastest frame: ${nums}`, 'Offered to pilots who do much of their damage from the flank or rear.', 'Transform (from Gen 2): moves at twice its boost speed but cannot fire while changed.', 'Weapons: light, quick-firing guns. Pilot stats: Reaction, and Piloting for the newer generations.'],
    fortress: [`Heavy, carries ${f.wl}: ${nums}`, 'Offered to pilots who fight with heavy ordnance or take more damage than they deal.', 'Siege mode (from Gen 2): cannot move; damage ×1.5, armour +4, defence −2.', `Weapons: ${wn('bazooka')}, ${wn('art')}, ${wn('gat')}; room for a ${BACKPACKS.shd.n}. Pilot stats: Shooting; it does not rely on dodging.`],
    multilock: [`Light and quick: ${nums}`, 'Offered to pilots who do much of their damage with lock-on weapons.', `Holds ${1 + 1} more target locks than other frames, 1 more again for each generation, and its lock-on weapons cost half the Focus.`, 'Full burst (from Gen 2): every ranged weapon fires once at every locked target, and at 2 more besides.', `Weapons: lock-on weapons (${wn('mlr')}, ${BACKPACKS.mis.n}, later a ${BACKPACKS.drn.n}). Pilot stats: Reaction for more locks, Endurance for the Focus to hold them.`],
  };
  return [`${f.n} frame`, ...body[l], 'Each generation raises the Piloting needed: +2 at Gen 2, +3 at Gen 3. Each point short costs 1 mobility and 7% speed.'].join('\n');
};
const scarTags = (p: Pilot, fear: string, other: string) => p.scars.map(q => tagT(q.k === 'adapted' ? `Adapted vs ${METHOD_NAMES[q.method!]}` : q.k === 'augmented' ? 'Augmented' : `${q.k === 'grudge' ? 'Grudge:' : 'Fears'} ${q.vsName}`, scarTip(q), q.k === 'fear' ? fear : other)).join('');
const triumphTags = (p: Pilot) => (Object.keys(p.triumphs) as Method[]).map(m => tagT(`${TRIUMPH_STEP[p.triumphs[m]!]} ${METHOD_NAMES[m]}`, triumphTip(m, p.triumphs[m]!), 'y')).join('');
/** A warning when the enemy in a contract fields newer suits than the player's squads (all of them, or just the ones picked to go). */
function genAlert(c: Campaign, m: Mission, ids?: string[]): string {
  const eg = Math.max(1, ...m.squads.map(q => q.gen ?? 1)); if (eg < 2) return '';
  const behind = [...new Set(c.squads.filter(q => q.suits > 0 && (!ids || ids.includes(q.id)) && c.gens[q.variant] < eg).map(q => q.variant))]; if (!behind.length) return '';
  return `<div class="pan note alert"><b>Warning: the enemy fields Gen ${eg} suits.</b> Your ${behind.map(v => VARIANTS[v].name).join(', ')} squads are still Gen ${Math.min(...behind.map(v => c.gens[v]))}, so they will be outgunned. Research newer suits in the Factory first, or take a contract with fewer stars.</div>`;
}
/** Story contracts carry a paragraph that depends on the war record, and the last one says the main character is no longer safe. */
function storyBox(c: Campaign, m: Mission): string {
  const t = storyNote(c, m); if (!t) return '';
  return `<div class="lbl">The story so far</div><p class="small">${esc(t)}</p>`;
}
/** A run: so many contracts, then the final battle. Shown as a count and as pips, so it never depends on colour alone. */
function runBar(c: Campaign): string {
  const run = c.run ?? { done: 0, len: ECON.runLen, won: 0 }, left = Math.max(0, run.len - run.done);
  const pips = Array.from({ length: run.len }, (_, i) => `<i class="${i < run.done ? 'on' : ''}"></i>`).join('');
  return `<div class="pan front"><div class="sr"><span>The war${c.war ? ` · war level ${c.war}` : ''}</span><b>${c.over ? (c.over === 'won' ? 'Won' : 'Lost') : c.final ? 'The final battle is next' : `Contract ${run.done + 1} of ${run.len}`}</b></div><div class="runpips" role="img" aria-label="${run.done} of ${run.len} contracts done">${pips}<i class="fin ${c.over ? 'on' : ''}"></i></div>
    <p class="small dim">${c.over ? 'This run is over.' : c.final ? 'Every contract is done. Win the final battle and the war is won. Lose it and the war is lost.' : `${left} more ${left === 1 ? 'contract' : 'contracts'}, then the final battle. Salvage runs count as a contract. Win it and the war is won, lose it and the war is lost.`}</p>${c.over ? '' : `<p class="small dim">${runSoFar(c).pts} upgrade points earned so far · ${runSoFar(c).next} more ${runSoFar(c).next === 1 ? 'contract' : 'contracts'} won for ${RUN_PTS.step} more</p>`}</div>`;
}
/** A third force is expected in this battle: say so before the player commits. */
function thirdAlert(c: Campaign, m: Mission): string {
  const tf = (m.third ?? []).map(id => c.rivals.find(h => h.id === id)).filter((h): h is Hero => !!h && heroReady(h)); if (!tf.length) return '';
  return `<div class="pan note alert"><b>Warning: third-force activity in this sector.</b> ${tf.length} of its aces may break into the battle. They attack both sides, and each is worth far more than a squad. They leave when badly hurt.</div>`;
}
/** Where a suit's numbers top out across every frame, generation and part, so a bar shows how this suit compares. */
const BAR_MAX = { hp: 1560, arm: 25, mob: 13, boost: 58, sight: 160 };
/** A stat row with a bar of 12 cells, as in the bridge demo's suit dossier. `v` of `max` fills the cells; past `max` every cell shows the colour. */
const seg = (k: string, shown: string | number, v: number, max: number, cls = 'acc') => { const n = Math.max(0, Math.min(12, Math.round((v / Math.max(1, max)) * 12))); return `<div class="sg ${cls}"><span>${k}</span><i class="cells" aria-hidden="true">${'<b class="on"></b>'.repeat(n)}${'<b></b>'.repeat(12 - n)}</i><em>${shown}</em></div>`; };
const meter = (v: number, max: number) => `<div class="meter ${v > max ? 'over' : ''}"><i style="width:${Math.min(100, (v / max) * 100)}%"></i></div>`;
const rankName = (h: Hero) => (h.pilot.rank === 4 && h.pilot.path === 'elite' ? 'Elite' : RANK_NAMES[h.pilot.rank]);
function toast(s: string) { if (!s) return; S.toast = s; render(); setTimeout(() => { if (S.toast === s) { S.toast = ''; render(); } }, 3200); }

/* ---------- menu ---------- */
/** Who the next campaign follows on from, when there is a finished life: their successor's name and talents are drawn once and kept while the form is open. */
function prepHeir(): Life | null {
  const past = fielded(); if (!S.heir && past.length) S.heir = past[past.length - 1];
  const heir = S.heirOn ? S.heir : null;
  if (heir && S.heirFor !== heir.id) { const hr = new RNG((Math.random() * 2 ** 31) | 0); S.heirFor = heir.id; S.heirTalents = inherit(heir.talents, hr); S.heirName = `${pilotName(hr).split(' ')[0]} ${heir.name.split(' ').slice(1).join(' ') || heir.name}`; }
  return heir;
}
/** History: every past main character. Filter by suit generation, frame, starting squad and kind of human; read their story and fights; hide or delete. */
function historyPage(): string {
  const all = legacy(), F = S.hf, show = all.map(l => ({ l })).filter(({ l }) => !!l.hidden === F.hidden
    && (!F.gen || String(l.suit?.gen ?? 0) === F.gen) && (!F.frame || l.suit?.lineage === F.frame) && (!F.origin || l.origin === F.origin) && (!F.type || String(l.type ?? 0) === F.type)).reverse();
  const opt = (k: keyof typeof S.hf, label: string, vals: [string, string][]) => `<label class="small">${label} <select data-hf="${k}"><option value="">Any</option>${vals.map(([v, n]) => `<option value="${v}" ${F[k] === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
  const gens = [...new Set(all.map(l => l.suit?.gen ?? 0).filter(Boolean))].sort((a, b) => a - b);
  let h = `<div class="lbl">Past lives</div><p class="small dim">Every main character of a finished life. Hidden ones do not fly in the Swarm or the Arena, are not offered as teachers and do not pass anything on.</p>
    <div class="row hf">${opt('gen', 'Suit', gens.map(g => [String(g), `Gen ${g}`]))}${opt('frame', 'Frame', LINEAGE_KEYS.map(k => [k, LINEAGES[k].n]))}${opt('origin', 'Started in', (['A', 'M', 'H', 'S', 'T'] as VarKey[]).map(v => [v, `${VARIANTS[v].name} squad`]))}${opt('type', 'Kind of human', HUMAN.names.map((n, i) => [String(i), n]))}</div>
    <div class="row">${btn('hshow', '0', `Shown ${all.filter(l => !l.hidden).length}`, F.hidden ? 'hbtn' : 'on hbtn')}${btn('hshow', '1', `Hidden ${all.filter(l => l.hidden).length}`, F.hidden ? 'on hbtn' : 'hbtn')}</div>`;
  if (!show.length) return h + `<p class="small dim">${all.length ? 'Nobody matches.' : 'Nobody yet. A main character is kept here when their life ends.'}</p>`;
  h += `<div class="hlist">${show.map(({ l }) => `<button class="mrow ${S.lifeSel === l.id ? 'sel' : ''}" data-a="lifesel" data-v="${esc(l.id)}"><span>${esc(l.name)}</span><em><span>${l.title}</span>${l.suit ? ` · <span>${LINEAGES[l.suit.lineage].n} Gen ${l.suit.gen}</span>` : ''}</em></button>`).join('')}</div>`;
  const l = all.find(x => x.id === S.lifeSel); if (!l) return h;
  const sr = (k: string, v: string | number) => `<div class="sr"><span>${k}</span><b>${v}</b></div>`;
  h += `<div class="pan"><h2>${esc(l.name)}</h2><p><span>${l.title}</span> · <span>${l.how === 'died' ? 'Killed' : l.how === 'won' ? 'Saw the war won' : l.how === 'lost' ? 'Saw the war lost' : 'Left'}</span> · <span>Week ${l.week}</span></p>
    ${sr('Kind of human', HUMAN.names[l.type ?? 0])}${sr('Nature', NATURES[(l.nature ?? 'ice') as Nature]?.n ?? '')}${l.origin ? sr('Started in', `${VARIANTS[l.origin].name} squad`) : ''}${l.suit ? sr('Suit', `${LINEAGES[l.suit.lineage].n} Gen ${l.suit.gen}`) : ''}${sr('Missions flown', l.missions)}${sr('Kills', l.kills)}${l.mentor ? sr('Teacher', esc(l.mentor.name)) : ''}
    ${l.aces?.length ? `<div class="lbl">Their aces ${l.aces.length}</div><p>${l.aces.map(a => tag(`${a.name} · ${LINEAGES[a.lineage].n} Gen ${a.gen}`)).join(' ')}</p>` : ''}
    <details class="fold"><summary>Story ${l.story.length}</summary><ol class="small">${l.story.map(x => `<li><span>Week ${x.w}:</span> <span>${esc(x.t)}</span></li>`).join('')}</ol></details>
    ${fightList(l.fights)}
    <div class="row">${btn('hhide', l.id, l.hidden ? 'Show again' : 'Hide', 'hbtn')}${btn('hdel', l.id, S.hdel === l.id ? 'Delete for good' : 'Delete', S.hdel === l.id ? 'bad hbtn' : 'hbtn')}</div>
    ${S.hdel === l.id ? `<p class="small bad">Press again to delete ${esc(l.name)} and their aces for good. This cannot be undone.</p>` : ''}</div>`;
  return h;
}
/** Everything the game keeps in this browser that is worth moving: the campaign, upgrades, past lives, beaten legends, the best Swarm result. */
const PROFILE_KEYS = ['mechawar.save.1', METAKEY, LEGACY, 'mechawar.legends', 'mechawar.swarm'];
const enc = (t: string) => btoa(unescape(encodeURIComponent(t))), dec = (t: string) => decodeURIComponent(escape(atob(t)));
/** A transfer code: MW2: + the stored values, so a whole profile moves to another device. */
function transferCode(): string {
  const data: Record<string, string> = {};
  for (const k of PROFILE_KEYS) { try { const v = localStorage.getItem(k); if (v) data[k] = v; } catch { /* storage unavailable */ } }
  return 'MW2:' + enc(JSON.stringify({ v: 2, at: new Date().toISOString().slice(0, 10), data }));
}
/** Read a code: a whole profile (MW2:) replaces what is here; an old campaign-only code replaces just the campaign. */
function takeCode(raw: string): string {
  const t = raw.trim(); if (!t) return 'Paste a code first';
  try {
    if (t.startsWith('MW2:')) {
      const o = JSON.parse(dec(t.slice(4))) as { v: number; data: Record<string, string> }; if (o?.v !== 2 || typeof o.data !== 'object') return 'That code could not be read';
      const camp = o.data['mechawar.save.1']; if (camp && !parse(camp)) return 'That code could not be read';
      for (const k of PROFILE_KEYS) { if (typeof o.data[k] === 'string') localStorage.setItem(k, o.data[k]); else localStorage.removeItem(k); }
      S.c = load(); S.menu = ''; S.showImport = false; return '';
    }
    const p = parse(dec(t)); if (!p) return 'That code could not be read';
    S.c = p; save(p); S.screen = 'base'; S.showImport = false; return '';
  } catch { return 'That code could not be read'; }
}
/** Whether the game is kept on this device, and how to put it on the home screen. */
function offlinePage(): string {
  const o = offline, st = o.state === 'ready' ? 'The whole game is on this device. It plays with no connection.' : o.state === 'wait' ? 'Downloading the game to this device (about 4 MB). Keep the page open.' : o.state === 'fail' ? 'The download did not finish. Connect to the internet and open the game again.' : 'This browser cannot keep the game for offline play.';
  return `<div class="lbl">Play offline</div><p><b>${st}</b></p>
    ${o.update ? `<p class="small">A new version has been downloaded. Your saves stay.</p><div class="row">${btn('useupdate', '', 'Use the new version', 'go')}</div>` : ''}
    <div class="lbl">On the home screen</div>${installed() ? '<p class="small">You are playing the installed game.</p>' : o.prompt ? `<p class="small">Install it to open it like any other app, with no address bar.</p><div class="row">${btn('install', '', 'Install the game', 'go')}</div>` : '<p class="small">Open the browser menu and choose Install app or Add to Home screen.</p>'}
    <div class="lbl">Good to know</div><p class="small dim">Saves live in the browser you play in. The installed game shares them with the browser it was installed from, not with other browsers or devices.</p><p class="small dim">Clearing this site's data in the browser deletes the saves too. Download a save file first.</p><p class="small dim">New versions arrive when you open the game with a connection.</p>`;
}
function savePage(sv: Campaign | null): string {
  const lives = legacy().length, pts = loadMeta().pts, code = S.showExport ? transferCode() : '';
  return `<div class="lbl">Transfer to another device</div>
    <p class="small dim">Everything lives in this browser. The transfer code carries all of it: the campaign${sv ? ` (week ${sv.week})` : ''}, upgrades (${pts} points), past lives (${lives}), beaten legends and your best Swarm result. Loading a code on the other device replaces what is there.</p>
    ${S.showExport ? `<textarea readonly id="exp">${esc(code)}</textarea><div class="row">${btn('copy', '', 'Copy the code', 'go sbtn')}${btn('savefile', '', 'Download as a file', 'sbtn')}</div>` : `<div class="row">${btn('showexport', '', 'Make a transfer code', 'go sbtn')}${btn('savefile', '', 'Download as a file', 'sbtn')}</div>`}
    <div class="lbl">Load from another device</div>
    ${S.showImport ? `<textarea id="imp" placeholder="Paste a transfer code or an old save code"></textarea><div class="row">${btn('import', '', 'Load this code', 'go sbtn')}</div>` : `<div class="row">${btn('showimport', '', 'Paste a code', 'sbtn')}${btn('pickfile', '', 'Load a file', 'sbtn')}</div><input type="file" id="loadfile" accept=".txt,text/plain" hidden>`}
    <div class="lbl">Delete</div>
    <p class="small dim">Deleting cannot be undone. Make a transfer code first if you might want it back.</p>
    <div class="row">${btn('delcamp', '', S.delSure === 'camp' ? 'Press again to delete' : 'Delete the campaign', S.delSure === 'camp' ? 'bad sbtn' : 'sbtn', !sv, sv ? '' : 'No campaign saved')}${btn('delall', '', S.delSure === 'all' ? 'Press again to delete' : 'Delete everything', S.delSure === 'all' ? 'bad sbtn' : 'sbtn')}</div>
    ${S.delSure === 'camp' ? '<p class="small bad">The campaign in progress goes. Upgrades, past lives and records stay.</p>' : S.delSure === 'all' ? '<p class="small bad">The campaign, upgrades, past lives, beaten legends and the Swarm record all go. The game starts as new.</p>' : ''}`;
}
function menu(): string {
  const sv = load(), items: [string, string, string][] = [...(sv ? [['continue', 'Continue campaign', `Week ${sv.week}`] as [string, string, string]] : []), ['new', 'New campaign', ''], ['meta', 'Upgrades', `${loadMeta().pts} points`], ['history', 'Past lives', `${legacy().length} lives`], ['swarm', 'The Swarm', `${swarmRoster(fielded()).length} aces`], ['arena', "Legends' Arena", `${Object.keys(beaten()).length}/${LEGENDS.length} beaten`], ['skirmish', 'Quick battle', ''], ['offline', 'Play offline', offline.update ? 'Update ready' : offline.state === 'ready' ? 'Downloaded' : ''], ['save', 'Transfer or delete', '']];
  const cur = items.some(i => i[0] === S.menu) ? S.menu : items[0][0];
  let d = '';
  if (cur === 'continue' && sv) d = `<div class="lbl">Saved campaign</div><h2>${esc(sv.name)}</h2><div class="sr"><span>Faction</span><b>${esc(sides(sv).ours)}</b></div><div class="sr"><span>Week</span><b>${sv.week}</b></div><div class="sr"><span>Funds</span><b class="${sv.funds < 0 ? 'bad' : ''}">${money(sv.funds)}</b></div><div class="sr"><span>Squads</span><b>${sv.squads.length}</b></div><div class="row">${btn('continue', '', 'Continue campaign', 'go')}</div>`;
  else if (cur === 'new') {
    const heir = prepHeir(), open = Math.min(WAR.max, loadMeta().war ?? 0), war = S.war < 0 || S.war > open ? open : S.war;
    if (!S.talents.length) { const pool = [...TALENT_KEYS]; while (S.talents.length < 3) S.talents.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]); S.talent = S.talents[0]; }
    d = `<div class="lbl">Commander</div><p><input id="cname" maxlength="30" placeholder="Commander name" value="${esc(S.cname)}" style="width:100%"></p>
      <div class="lbl">Names in the story</div><p class="small dim">Leave blank for the usual names. The villain's name is used once your main enemy shows up.</p>
      <p><input id="sours" maxlength="28" placeholder="${esc(FACTIONS[S.faction === 1 ? 1 : 0].n)}" value="${esc(S.sours)}" style="width:100%" aria-label="Your side"></p>
      <p><input id="sfoe" maxlength="28" placeholder="${esc(FACTIONS[S.faction === 1 ? 0 : 1].n)}" value="${esc(S.sfoe)}" style="width:100%" aria-label="The enemy side"></p>
      <p><input id="svil" maxlength="24" placeholder="Main villain (picked by the war)" value="${esc(S.svil)}" style="width:100%" aria-label="Main villain"></p>
      ${S.heir ? `<div class="lbl">Whose life</div><div class="row">${btn('heir', '1', `Successor of ${esc(S.heir.name)}`, S.heirOn ? 'on' : '')}${btn('heir', '0', 'Someone new', S.heirOn ? '' : 'on')}</div><p class="small dim">${esc(S.heir.name)}, ${S.heir.title}: ${S.heir.missions} missions, ${S.heir.kills} kills, ${S.heir.how === 'died' ? `killed in week ${S.heir.week}` : S.heir.how === 'won' ? `saw the war won in week ${S.heir.week}` : S.heir.how === 'lost' ? `saw the war lost in week ${S.heir.week}` : `left in week ${S.heir.week}`}.</p>` : ''}
      <div class="lbl">Main character</div><p class="small dim">One pilot whose life the campaign follows. They start as a recruit in one of your squads and earn their way to Ace. They can be killed in any battle. If they are, someone close to them takes up the fight.</p>
      <p><input id="lname" maxlength="24" placeholder="${heir ? esc(S.heirName) : "Main character's name"}" value="${esc(S.lname)}" style="width:100%"></p>
      <div class="lbl">Starts as a pilot in</div><div class="row">${(['A', 'M', 'H', 'S', 'T'] as VarKey[]).map(v => btn('origin', v, `${VARIANTS[v].name} squad`, S.origin === v ? 'on' : '')).join('')}</div>
      <div class="lbl">Kind of human</div>${heir ? `<p class="small">${HUMAN.names[heir.type ?? 0]}, like ${esc(heir.name)}: family keeps it.</p>` : `<div class="row">${HUMAN.names.map((n, i) => { const ok = typesOpen().includes(i); return btn('htype', String(i), n, S.htype === i && ok ? 'on' : '', !ok, ok ? '' : 'Unlock this type on the Upgrades screen first.'); }).join('')}</div><p class="small">${HUMAN.spec[typesOpen().includes(S.htype) ? S.htype : 0]}: ${HUMAN.lv[typesOpen().includes(S.htype) ? S.htype : 0][Math.min(2, loadMeta().up[`sp${typesOpen().includes(S.htype) ? S.htype : 0}`] ?? 0)]}</p>`}
      <div class="lbl">Nature</div><div class="row">${(Object.keys(NATURES) as Nature[]).map(k => btn('nature', k, NATURES[k].n, S.nature === k ? 'on' : '')).join('')}</div><p class="small">${NATURES[S.nature].d}</p>
      ${heir ? `<p class="small dim">Carries ${esc(heir.name)}'s name and successor machine (${LINEAGES[heir.suit?.lineage ?? 'general'].n}). Skill inheritance happens only if they fall in battle; past legends may also appear during the war to take them as a student.</p>` : ''}
      <div class="lbl">Talent</div><div class="row">${S.talents.map(k => btn('talent', k, TALENTS[k].n, S.talent === k ? 'on' : '')).join('')}${btn('reroll', '', 'Draw three others')}</div><p class="small">${TALENTS[S.talent].d(1)} ${TALENTS[S.talent].early ? 'Works from the first day.' : 'Works once they are an Ace.'}</p><p class="small dim">Three drawn out of ${TALENT_KEYS.length}. More are won as contract rewards, up to ${TALENT_CAP} at once.</p>
      <div class="lbl">Faction</div><div class="row">${FACTIONS.map((f, i) => btn('faction', String(i), `<i class="sw" style="background:${f.col}"></i> ${f.n}`, S.faction === i ? 'on' : '')).join('')}${btn('faction', '2', '<i class="sw" style="background:#e2e8f0"></i> Arbiters', (S.faction as number) === 2 ? 'on' : '')}</div>${(S.faction as number) === 2 ? '<p class="small">The third side: three aces a generation or two ahead, a fast stealth carrier and no squads. You fight both blocs. Each contract has a main-story intervention and side missions; what you hit tips the world balance, how you fight decides whether both blocs turn on you. New aces come from prisoners you talk round and from pilots who defect.</p>' : ''}
      <p class="small dim">Both armies use the same suits for now. Everyone starts as recruits. Aces, yours and the enemy's, rise from squads that fight well.</p>
      ${open ? `<div class="lbl">War level</div><div class="row">${Array.from({ length: open + 1 }, (_, i) => btn('war', String(i), i ? `Level ${i}` : 'Ordinary war', war === i ? 'on' : '')).join('')}</div>${warText(war).map(t => `<p class="small">${t}</p>`).join('')}${open < WAR.max ? `<p class="small dim">Win the final battle at level ${open} to open level ${open + 1}.</p>` : ''}` : ''}
      <div class="lbl">Difficulty</div><div class="row">${btn('easy', '0', 'Normal', S.easy ? '' : 'on')}${btn('easy', '1', 'Easier', S.easy ? 'on' : '', false, 'A quarter fewer enemy squads in every mission')}</div><p class="small dim">Easier means a quarter fewer enemy squads.</p><div class="row">${btn('new', '', 'Start', 'go')}</div>${sv ? '<p class="small dim">Starting a new campaign replaces the saved one.</p>' : ''}`;
  }
  else if (cur === 'meta') {
    const m = loadMeta(), past = fielded();
    d = `<div class="lbl">Upgrades that last</div><div class="sr"><span>Points to spend</span><b>${m.pts}</b></div><p class="small dim">A finished run pays points: 1 for each contract won, 3 for reaching the final battle, 10 for winning it, 1 for each ace alive at the end. What you buy here applies to every new campaign.</p>
      ${META_KEYS.filter(k => !/^sp\d$/.test(k)).flatMap(k => k === 'ty1' ? ['ty0', k] : [k]).map(k => {
        const buy = (key: string, label: string, cost: number) => { const lock = warLock(m, key), poor = m.pts < cost; return { lock, b: btn('buymeta', key, label, 'go', poor || !!lock, lock || (poor ? `That costs ${cost} points. You have ${m.pts}.` : '')) }; };
        const ty = /^ty(\d)$/.exec(k);
        if (ty) { // one row per kind of human: unlock it, then the same row levels its specialty
          const i = +ty[1], have = i === 0 || (m.up[k] ?? 0) > 0, sp = `sp${i}`, SD = META[sp], sl = m.up[sp] ?? 0, spTop = sl >= SD.cost.length;
          const head = `<b>${HUMAN.names[i]}</b> <small class="dim">${have ? `${HUMAN.spec[i]} · level ${sl + 1} of ${SD.cost.length + 1}` : 'Locked'}</small>`;
          if (!have) { const D = META[k], x = buy(k, `${D.cost[0]} pts`, D.cost[0]); return `<div class="lrow"><span>${head}<br><span class="small">${D.d(1)}</span>${x.lock ? `<br><span class="small warn">${x.lock}</span>` : ''}</span><span>${x.b}</span></div>`; }
          const x = spTop ? null : buy(sp, `${SD.cost[sl]} pts`, SD.cost[sl]);
          return `<div class="lrow"><span>${head}<br><span class="small">${i === 0 ? 'Every main character can be a Natural. ' : 'Unlocked. '}Now: ${HUMAN.lv[i][sl]}</span>${spTop ? '' : `<br><span class="small dim">Next: ${HUMAN.lv[i][sl + 1]}</span>`}</span><span>${spTop ? tag('Highest level', 'g') : x!.b}</span></div>`;
        }
        const D = META[k], lv = m.up[k] ?? 0, top = lv >= D.cost.length, x = top ? null : buy(k, `${D.cost[lv]} pts`, D.cost[lv]); return `<div class="lrow"><span><b>${D.n}</b> <small class="dim">Level ${lv} of ${D.cost.length}</small><br><span class="small">${top ? D.d(lv) : `Next: ${D.d(lv + 1)}`}</span>${x?.lock ? `<br><span class="small warn">${x.lock}</span>` : ''}</span><span>${top ? tag('Highest level', 'g') : x!.b}</span></div>`; }).join('')}
      <div class="lbl">War level</div><div class="sr"><span>Highest level open</span><b>${m.war ?? 0} of ${WAR.max}</b></div><p class="small dim">${(m.war ?? 0) >= WAR.max ? 'Every war level is open.' : `Win the final battle at level ${m.war ?? 0} to open level ${(m.war ?? 0) + 1}.`} Each level gives the enemy more aces, in later suits with better gear, and pays ${Math.round(WAR.pts * 100)}% more points. You choose the level when you start a campaign.</p>
      <div class="lbl">Past lives ${past.length}</div>${past.length ? past.slice().reverse().slice(0, 8).map(l => `<div class="sr"><span>${esc(l.name)} · ${l.title}</span><b>${(l.aces ?? []).length} aces</b></div>`).join('') : '<p class="small dim">None yet.</p>'}
      <p class="small dim">Every main character and the aces who flew with them at the end are kept here, for the endless mode that is still to be built.</p>`;
  }
  else if (cur === 'history') d = historyPage();
  else if (cur === 'swarm') {
    const aces = swarmRoster(fielded()), best = swarmBest();
    d = `<div class="lbl">The Swarm</div><p>Every ace your runs have kept flies again, in the suit they had then, with ${Object.values(SWARM.army).reduce((a, b) => a + b, 0)} veteran Gen ${SWARM.gen} squads. Against them, a core that cannot be destroyed and swarm units that never stop coming.</p>
      <p class="small">The swarm does not destroy, it takes over: every touch adds to a unit's infection, and at 100% the unit fights for the swarm. Shields facing the swarm keep it out, support squads clean it, an ace can cut away the infected parts, and from ${INFECT.selfAt}% a unit can self-destruct and take the swarm around it down. Only Gen 10 suits carry a weapon that clears the swarm by the hundred.</p>
      <p class="small">Aces in suits above Gen 3 shake infection off better: it reaches a Gen 8 suit at half the rate, a Gen 10 suit at 30%.</p>
      <p class="small">The swarm grows with the aces you bring: up to ${SWARM.aces} aces it is as it was; with more, each wave is larger, and past ${Math.round(SWARM.aces * SWARM.cntMax)} aces each swarm suit is also tougher.</p>
      <p class="small">Hold the line until ${swarmOpen(aces.length)} swarm suits are destroyed and the core opens. Then keep one ace at the core for ${SWARM.need} seconds. You lose if the mothership falls, the army is gone, or ${SWARM.limit / 60} minutes pass.</p>
      <div class="sr"><span>Aces who will fly</span><b>${aces.length}</b></div>${best ? `<div class="sr"><span>Best</span><b>${best.won ? `Core reached in ${fmtT(best.t)}` : `${best.wave} waves held`}</b></div>` : ''}
      ${aces.length ? `<div class="lbl">Who flies</div>${aces.slice(0, 24).map(a => `<div class="sr"><span>${esc(a.name)}${a.mentor ? ` <small class="dim">(${esc(a.mentor.name)}'s student)</small>` : ''}</span><b>${a.lead ? 'Main character' : 'Ace'} · ${LINEAGES[a.lineage].n} Gen ${a.gen}</b></div>`).join('')}${aces.length > 24 ? `<p class="small dim">And ${aces.length - 24} more.</p>` : ''}` : ''}
      <div class="row">${btn('swarm', '', 'Fight', 'go', !aces.length, aces.length ? '' : 'No aces kept yet. Finish a run first: its main characters and the aces with them are kept for this battle.')}</div>${aces.length ? '' : '<p class="small dim">No aces kept yet. Finish a run first: its main characters and the aces with them are kept for this battle.</p>'}
      <p class="small dim">The more runs you finish, the more aces fly here. A win here does not pay points yet.</p>`;
  }
  else if (cur === 'arena') {
    const aces = swarmRoster(fielded()), won = beaten(), n = S.arL.length, bonds = bondsOf(S.arL);
    S.arA = S.arA.filter(k => aces.some(a => a.key === k));
    const why = !aces.length ? 'No aces kept yet. Finish a run first: its main characters and the aces with them fight here.' : !n ? 'Pick at least one legend.' : S.arA.length !== n ? `Pick ${n} of your aces: as many as the legends.` : '';
    const kitRow = (lab: string, id: string, t = 0) => { const u = gearArt(id); return `<div class="kit">${u ? `<img src="${u}" alt="">` : '<i></i>'}<span><small>${lab}</small>${id ? (WEAPONS[id]?.n ?? BACKPACKS[id]?.n ?? id) + (t > 1 ? ' ' + mkName(t) : '') : 'None'}</span></div>`; };
    const kit = (p: { w1: string; w1t?: number; w2: string; w2t?: number; wm?: string; wmt?: number; bp: string }) => `<div class="lbl">Weapons and equipment</div><div class="kits">${kitRow('Main weapon', p.w1, p.w1t)}${kitRow('Second weapon', p.w2, p.w2t)}${kitRow('Melee weapon', p.wm || 'knife', p.wmt ?? 1)}${kitRow('Backpack', p.bp)}</div>`;
    const bars = (st: Stats) => `<div class="pstats">${(['re', 'pi', 'sh', 'me', 'en'] as const).map(k => `<div${tipAttr(STAT_TIP[k])}><span>${STAT_NAMES[k]}</span><i><b style="width:${Math.min(100, (st[k] / 24) * 100)}%"></b></i><em>${Math.floor(st[k])}</em></div>`).join('')}</div>`;
    const pic = (u: string | null, big = false) => u ? `<img class="${big ? 'pkart' : 'pkth'}" src="${u}" alt="">` : `<span class="${big ? 'pkart' : 'pkth'} none"></span>`;
    const row = (key: string, sel: string, on: boolean, full: boolean, fullWhy: string, thumb: string | null, head: string, sub: string, body: () => string) => {
      const open = S.arOpen === key;
      return `<div class="pk${on ? ' on' : ''}${open ? ' open' : ''}"><button class="pk-main" data-a="aro" data-v="${esc(key)}" aria-expanded="${open}">${pic(thumb)}<span class="pk-t">${head}<small>${sub}</small></span><span class="pk-chev" aria-hidden="true">${open ? '▾' : '▸'}</span></button>${sel === 'arl' || sel === 'ara' ? btn(sel, key.slice(2), on ? 'Picked' : 'Pick', 'pk-sel' + (on ? ' on' : ''), full, full ? fullWhy : '') : ''}${open ? `<div class="pk-body">${body()}</div>` : ''}</div>`;
    };
    d = `<div class="lbl">Legends' Arena</div><p>Pick up to ${ARENA_MAX} legends, then as many of your History Aces. Aces only. Tap a name for the pilot, the suit and its kit.</p>
      <details class="rules"><summary>How the arena works</summary><p class="small">Legends of every war, each in an older suit than yours, and each still more than a match for one of your best. Every pilot is a kind of human (by Reaction: Natural, Enhanced, Coordinator, Awakened, Innovator), and you can see it in how they get out of the way of a shot. A legend reads how a suit moves (only half its mobility counts against them), cannot be silenced, takes only part of each blow (more of it when several fight together), and has a signature move. Some fight better beside an old friend or rival. Win when every legend is down; lose when every ace of yours is. After ${LEG_LIMIT / 60} minutes the side with more strength left takes it. Your aces cannot die here.</p></details>
      <div class="lbl">Legends · ${n}/${ARENA_MAX} picked</div>
      ${LEGENDS.map(l => { const on = S.arL.includes(l.id), full = !on && n >= ARENA_MAX, st = { ...l.stats }; for (const k of ['re', 'pi', 'sh', 'me', 'en'] as const) st[k] += LEG_STAT;
        const mine = BONDS.filter(b => b.a === l.id || b.b === l.id);
        return row('l:' + l.id, 'arl', on, full, `You can pick ${ARENA_MAX} at most.`, legendArt(l.id) ?? hangarArt(l.lineage, l.gen), `<b>${esc(l.name)}</b> ${l.title}${won[l.id] ? ' <b class="good">✓</b>' : ''}`, `${LINEAGES[l.lineage].n} Gen ${l.gen} · ${HUMAN.names[l.human ?? 0]}`,
          () => `<div class="pk-top">${pic(legendArt(l.id) ?? hangarArt(l.lineage, l.gen), true)}<div><div class="lbl">Signature move</div><p><b>${l.call}</b><br><span class="small">${l.does}</span></p><p class="small dim">Tribute to ${l.tribute}.${won[l.id] ? ' Beaten.' : ''}</p></div></div>${bars(st)}${kit({ w1: l.w1, w1t: 3, w2: l.w2, w2t: 3, bp: l.bp })}${mine.length ? `<div class="lbl">Bonds</div>${mine.map(b => `<div class="sr"><span>${b.name}: with ${esc(LEGEND_BY[b.a === l.id ? b.b : b.a].name)}</span><b>${b.does}</b></div>`).join('')}` : ''}`); }).join('')}
      ${bonds.length ? `<div class="lbl">Bonds in play</div>${bonds.map(b => `<div class="sr"><span>${b.name}: ${esc(LEGEND_BY[b.a].name)} and ${esc(LEGEND_BY[b.b].name)}</span><b>${b.does}</b></div>`).join('')}` : ''}
      <div class="lbl">Your History Aces · ${S.arA.length}/${n || '–'} picked</div>
      ${aces.length ? aces.map(a => { const on = S.arA.includes(a.key), full = !on && S.arA.length >= n, L = LINEAGES[a.lineage];
        return row('a:' + a.key, 'ara', on, full, n ? `${n} picked already: as many as the legends.` : 'Pick a legend first.', hangarArt(a.lineage, a.gen), `<b>${esc(a.name)}</b> ${a.lead ? 'Main character' : 'Ace'}`, `${L.n} Gen ${a.gen} · ${HUMAN.names[a.human ?? humanOf(a.stats.re)]}`,
          () => `<div class="pk-top">${pic(hangarArt(a.lineage, a.gen), true)}<div><div class="lbl">Record</div><p class="small">${RANK_NAMES[a.rank] ?? ''}${a.lead ? ' · Main character' : ''}<br>From the run of ${esc(a.from)}${a.mentor ? `<br>Taught by ${esc(a.mentor.name)}` : ''}</p></div></div>${bars(a.stats)}${kit(aceParts(a))}`); }).join('') : '<p class="small dim">No aces kept yet. Finish a run first: its main characters and the aces with them fight here.</p>'}
      <div class="arbar"><span>${n} legend${n === 1 ? '' : 's'} against ${S.arA.length} ace${S.arA.length === 1 ? '' : 's'}</span>${btn('arena', '', 'Fight', 'go', !!why, why)}</div>${why ? `<p class="small dim">${why}</p>` : ''}`;
  }
  else if (cur === 'skirmish') d = `<div class="lbl">Quick battle</div><p>One even fight, 8 squads and an ace on each side, outside the campaign. Good for trying the controls.</p><div class="row">${btn('skirmish', '', 'Fight', 'go')}</div><div class="lbl">Three-way battle (test)</div><p class="small">Three aces of yours against two armies that are also fighting each other. Each battle draws one objective: destroy a number of suits, sink one mothership, disarm enemy units, or clear the field. A first look at the third side; the campaign for it comes next.</p><div class="row">${btn('skirmish3', '', 'Fight', 'go')}</div>`;
  else if (cur === 'offline') d = offlinePage();
  else d = savePage(sv);
  return `<div class="page"><div class="hero-band"><div class="hb-top"><span class="kicker">Mercenary command</span>${langBtn()}${themeBtn()}</div><h1 style="display:flex;align-items:center;gap:12px"><img src="./favicon.svg" alt="" style="width:38px;height:38px;flex:none">Mecha War</h1><p class="dim">Lead a mercenary army of mobile suits. Take contracts, fight battles the Total War way, and turn green pilots into aces with suits built around how they fight.</p></div>
    <div class="duo"><div class="ulist">${items.map(i => `<button class="mrow ${i[0] === cur ? 'sel' : ''}" data-a="menusel" data-v="${i[0]}"><i>▸</i><span>${i[1]}</span><em>${i[2]}</em></button>`).join('')}</div><div class="pan det">${d}</div></div><div class="ver-badge" title="Build ${BUILD_SHA}">v${APP_VER}</div></div>`;
}
function intel(c: Campaign, m: Mission): string {
  if (m.type === 'scrap') return `${m.piles!.length} salvage piles reported.${c.scrapStreak ? ' This area has been picked over recently.' : ''}`;
  const n = m.squads.length; let s: string;
  if (m.intel === 0) s = `Roughly ${Math.max(2, Math.round(n / 3) * 3)} enemy squads. No detail.`;
  else {
    const by = VAR_KEYS.map(v => [VARIANTS[v].name, m.squads.filter(q => q.variant === v).length] as const).filter(x => x[1]).map(x => `${x[1]} ${x[0]}`).join(', ');
    s = `${n} enemy squads: ${by}.`;
    if (m.intel >= 2) s += ` Mostly ${SQUAD_RANK_NAMES[Math.round(m.squads.reduce((a, q) => a + q.rank, 0) / n)].toLowerCase()}${m.squads.some(q => q.elite) ? ', led by a commander squad' : ''}.`;
  }
  const rv = m.rivals.map(id => c.rivals.find(h => h.id === id)).filter((h): h is Hero => !!h);
  if (rv.length) s += m.intel >= 1 || m.hunt ? '<br>Enemy aces: ' + rv.map(h => `<b>${esc(h.pilot.name)}</b>${h.scouted ? ` (${LINEAGES[h.suit.lineage].n} frame${h.last ? `; last time ${esc(h.last)}` : ''})` : ' (never fought)'}`).join(', ') : '<br>Enemy aces: unknown.';
  else if (m.intel >= 1) s += '<br>No enemy aces reported.';
  return s;
}
function missions(c: Campaign): string {
  const w = weeklyCost(c), short = c.squads.filter(s => s.suits < 5), cost = short.reduce((a, s) => a + refillCost(s, c.gens[s.variant]), 0);
  let h = '';
  for (const [i, p] of c.pending.entries()) {
    const sq = c.squads.find(s => s.id === p.squadId), orphans = c.heroes.filter(x => x.pilot.rank < 4), wk = weeklyCost(c), bill = wk.wages + wk.upkeep - wk.budget;
    if (p.lead) {
      h += `<div class="pan note"><h2>${esc(p.name)} has earned a custom suit</h2><p>${esc(p.name)} has flown the Road to Ace in ${esc(sq?.name ?? '?')} squad to its end. Their style suits a <b>${LINEAGES[p.lineage].n}</b> frame.</p>
        <div class="row">${btn('promote', `${i}:new`, `New custom suit — ${money(NEW_SUIT_COST)}`, 'go', c.funds < NEW_SUIT_COST, c.funds < NEW_SUIT_COST ? `Costs ${money(NEW_SUIT_COST)}. You have ${money(c.funds)}.` : '')}</div>
        <p class="small dim">The offer waits until you can pay for the suit. As an Ace they are paid ${money(ECON.heroWage[4])} for each mission they fly.</p></div>`;
      continue;
    }
    if (p.join) {
      const js = joinSquad(c);
      h += `<div class="pan note"><h2>Wants to join: ${esc(p.name)}</h2><p>${esc(`${p.name} is the ${p.join.rel} of an enemy ${p.join.unit} pilot your army killed in week ${p.join.week}.`)} They blame the command that sent that pilot to die, not you, and ask to fly for you. Their style suits a <b>${LINEAGES[p.lineage].n}</b> frame.</p><div class="row">
        ${btn('promote', `${i}:new`, `New custom suit — ${money(NEW_SUIT_COST)}`)}
        ${orphans.map(o => btn('promote', `${i}:${o.id}`, `Take over ${esc(o.pilot.name)}'s suit`)).join('')}
        ${btn('promote', `${i}:elite`, js ? `Make commander of ${esc(js.name)}` : 'Make squad commander', '', !js, js ? 'The best of the squads that have no commander yet' : 'Every squad already has a commander')}${btn('promote', `${i}:stay`, 'Turn them away')}</div>
        <div class="cost"><div class="lbl">What it costs each week</div><div class="sr"><span>Weekly bill now, after the war budget</span><b>${money(bill)}</b></div><div class="sr"><span>As an Ace</span><b>+${money(ECON.heroWage[4])} for each mission they fly</b></div><div class="sr"><span>As squad commander</span><b>${money(bill + ECON.eliteWage)} a week (+${money(ECON.eliteWage)})</b></div></div></div>`;
      continue;
    }
    h += `<div class="pan note"><h2>Promotion: ${esc(p.name)}</h2><p>${esc(p.name)} of ${esc(sq?.name ?? '?')} squad has fought well enough to become ${p.path === 'ace' ? 'an Ace' : 'an Elite'}. Their style suits a <b>${LINEAGES[p.lineage].n}</b> frame.</p><div class="row">
      ${btn('promote', `${i}:new`, `New custom suit — ${money(NEW_SUIT_COST)}`)}
      ${orphans.map(o => btn('promote', `${i}:${o.id}`, `Take over ${esc(o.pilot.name)}'s suit`)).join('')}
      ${btn('promote', `${i}:elite`, 'Make squad commander', '', !!sq?.elite, sq?.elite ? 'This squad already has a commander' : 'Commander squads steady nearby units')}${btn('promote', `${i}:stay`, 'Not now')}</div>
      <div class="cost"><div class="lbl">What it costs each week</div><div class="sr"><span>Weekly bill now, after the war budget</span><b>${money(bill)}</b></div><div class="sr"><span>As an Ace</span><b>+${money(ECON.heroWage[4])} for each mission they fly</b></div><div class="sr"><span>As squad commander</span><b>${money(bill + ECON.eliteWage)} a week (+${money(ECON.eliteWage)})</b></div>
      <p class="small dim">An Ace also needs a custom suit (${money(NEW_SUIT_COST)} once) and keeps ${Math.round(ECON.killShare[4] * 100)}% of their kill bounties. An Ace is paid only for the missions they fly: ${money(ECON.heroWage[4])} each, ${money(ECON.heroWage[5])} as a Legend. An Ace left at the base costs nothing. The war budget pays squads only, never Aces or commanders.</p></div></div>`;
  }
  if (short.length) h += `<div class="pan note"><b>${short.length} squad${short.length > 1 ? 's are' : ' is'} under strength.</b> ${c.inv.spare ? `${c.inv.spare} spare suit parts in store. ` : ''}${btn('refillall', '', `Refill all — up to ${money(cost)}`)}${c.funds < cost ? ` <span class="small dim">Replacement suits can be bought on credit, down to ${money(ECON.debtFloor)}.</span>` : ''}</div>`;
  for (const [i, p] of (c.picks ?? []).entries()) {
    if (p.kind === 'talent' && c.lead) {
      h += `<div class="pan note"><h2>A talent for ${esc(c.lead.name)}</h2><p class="small dim">A contract reward, ${RARITY[p.tier]} at best. Choose one. A talent they already hold goes up a level.</p>
        ${p.keys.map(k => { const have = gift(c, k), T = TALENTS[k]; return `<div class="lrow"><span>${btn('picktalent', `${i}:${k}`, have ? `${T.n}: level ${have + 1}` : T.n, 'go')}</span><span class="small">${tag(RARITY[T.r], T.r === 2 ? 'y' : T.r === 1 ? 'g' : '')} ${T.d(have + 1)}${T.early || leadHero(c) ? '' : ' Works once they are an Ace.'}</span></div>`; }).join('')}</div>`;
    } else if (p.kind === 'teach' && c.lead) {
      const mate = c.heroes.find(q => q.id === p.hero); if (!mate) continue;
      h += `<div class="pan note"><h2>${esc(mate.pilot.name)} can learn from ${esc(c.lead.name)}</h2><p class="small dim">They are closest wingmates now. ${esc(mate.pilot.name)} can learn one of these talents, at level 1, and keeps it for good.</p>
        ${p.keys.map(k => `<div class="lrow"><span>${btn('teach', `${i}:${k}`, TALENTS[k].n, 'go')}</span><span class="small">${TALENTS[k].d(1)}</span></div>`).join('')}<div class="row">${btn('skippick', `${i}`, 'Teach nothing')}</div></div>`;
    } else if (p.kind === 'prisoner') {
      const q = p.hero.pilot;
      h += `<div class="pan note"><h2>${esc(q.name)} surrendered</h2><p class="small dim">With nothing left to fight with, ${esc(q.name)} (${RANK_NAMES[q.rank]}, ${LINEAGES[p.hero.suit.lineage].n} Gen ${p.hero.suit.gen}) gave up. What happens to them is up to you.</p>
        <div class="lrow"><span>${btn('prisoner', `${i}:join`, 'Talk them into joining', 'go')}</span><span class="small">They fly their own suit for you. Mercy +3.</span></div>
        <div class="lrow"><span>${btn('prisoner', `${i}:free`, 'Let them go')}</span><span class="small">They go back to their side and may fight you again. Mercy +2. Their better weapons stay with you.</span></div>
        <div class="lrow"><span>${btn('prisoner', `${i}:hand`, 'Hand them over')}</span><span class="small">You never see them again. Their better weapons stay with you.</span></div></div>`;
    } else if (p.kind === 'turn' && c.lead) {
      const pl = pathLines(c, p.who);
      h += `<div class="pan note alert"><h2>The turn: how ${esc(c.lead.name)} fights from now on</h2><p class="small">${esc(p.text)}</p><p class="small dim">This choice comes once in a life and cannot be changed.</p>
        <div class="lrow"><span>${btn('path', `${i}:disable`, 'Cut the fuse too', 'go pathb')}</span><span class="small">${esc(pl.disable)} <b>They disable, never kill. What they disable can no longer blow itself up, and more enemies give up. Mercy +2 for each enemy who surrenders.</b></span></div>
        <div class="lrow"><span>${btn('path', `${i}:kill`, 'Aim for the cockpit', 'pathb')}</span><span class="small">${esc(pl.kill)} <b>They aim for the cockpit. Attack +1, their bounties and experience ×1.5. Nobody they fight surrenders, and avengers come more often.</b></span></div></div>`;
    } else if (p.kind === 'mentor' && c.lead) {
      h += `<div class="pan note"><h2>Encountered ${esc(p.name)}</h2><p class="small dim">${esc(p.name)} survived past wars and offers to take ${esc(c.lead.name)} as their student.</p><p class="small dim"><span>${p.title}</span> · <span>Command ${p.co}</span> · <span>Can teach up to level ${p.maxLv}</span></p>
        ${p.keys.map(({ k, lv }) => `<div class="lrow"><span>${btn('mentor', `${i}:${k}:${lv}`, `Become student · ${TALENTS[k].n} · Lv ${lv}`, 'go')}</span><span class="small">${TALENTS[k].d(lv)}</span></div>`).join('')}<div class="row">${btn('skippick', `${i}`, 'Decline')}</div></div>`;
    }
  }
  if (c.over) {
    const pts = runPoints(c), nextBtn = btn('nextlife', '', 'Start the next run', 'go', false, 'A new campaign. A successor inherits a version of the talents');
    h += `<div class="pan note ${c.over === 'lost' ? 'alert' : ''}"><b>${c.over === 'won' ? 'The war is won.' : 'The war is lost.'}</b> This run is over. It earned ${pts.n} points to spend on upgrades that last.
      ${pts.lines.filter(l => l[1]).map(l => `<div class="sr"><span>${l[0]}</span><b>+${l[1]}</b></div>`).join('')}${warOpens(c) ? `<p class="small"><b>War level ${warOpens(c)} is open.</b> A harder war that pays more points. You choose the level when you start a campaign.</p>` : ''}<div class="row">${nextBtn}${btn('tometa', '', 'Spend points on upgrades')}</div></div>`;
  } else if (c.final) h += `<div class="pan note alert"><b>The final battle: The Last Line.</b> Every contract of this run is done. Win and the war is won. Lose and the war is lost. ${c.lead && !c.lead.fell ? `${esc(c.lead.name)} can be killed here like anyone else.` : ''}</div>`;
  h += runBar(c);
  if (c.arb) { const { A, B } = blocs(c), b = c.arb.balance, pos = 50 + b / 2;
    h += `<div class="pan arbbar"><div class="lbl">World balance</div><div class="bal"><span>${esc(A)}</span><span class="balt"><i style="left:${pos}%"></i></span><span>${esc(B)}</span></div>
      <p class="small">${b === 0 ? 'Even.' : `<span>${esc(b > 0 ? B : A)}</span> ahead by ${Math.abs(b)}.`} Hostility towards you: <b class="${c.arb.hostility >= ARB.coalAt ? 'bad' : ''}">${c.arb.hostility}/${ARB.coalAt}</b> ${c.arb.hostility >= ARB.coalAt ? '<b class="bad">Both blocs now fight together against you.</b>' : 'Sinking motherships and killing aces raise it; enemies who give up lower it.'} Interventions won: ${c.arb.main}.</p></div>`; }
  if (c.story?.open && !c.log.length) h += `<div class="pan note"><b>The war</b><p class="small">${esc(c.story.open)}</p></div>`;
  const cur = c.board.find(m => m.id === S.msel) ?? c.board[0], spots = new Map(c.board.map(m => [m.id, missionSpot(c.seed, m.seed)]));
  const kv = (k: string, v: string, cls = '') => `<div class="sr"><span>${k}</span><b class="${cls}">${v}</b></div>`;
  h += `<div class="scr-title">Missions<small>One mission per week. Wages and upkeep this week: ${money(w.wages + w.upkeep)}. War budget from your faction: ${money(w.budget)}. Aces are paid only for the missions they fly.</small></div><div class="mi"><div class="mi-map">
    <div class="mi-hud">THEATRE // SORTIE BOARD</div>
    ${theatre(c.seed, c.board.map((m, i) => ({ id: m.id, x: spots.get(m.id)!.x, y: spots.get(m.id)!.y, label: String(i + 1).padStart(2, '0'), sel: m === cur })))}
    <div class="mi-list">${c.board.map((m, i) => { const sp = spots.get(m.id)!; return `<button class="mrow ${m === cur ? 'sel' : ''}" data-a="msel" data-v="${m.id}"><small><span>${String(i + 1).padStart(2, '0')} · ${sp.sector}</span><span>${TYPE_NAMES[m.type]}</span></small><b>${m.arbMain ? '<span>◆</span> ' : ''}<span>${esc(m.name)}</span></b><em>${m.diff ? starText(stars(c, m)) : 'Low risk'}${m.pay ? ` · ${money(m.pay)}` : ''}${m.loot ? ` · ${LOOT_SHORT[m.loot.k]}` : ''}</em></button>`; }).join('')}</div>
    <div class="mi-foot">MOTHERSHIP // HULL ${shipOf(c).hp} · HANGAR SLOTS ${c.hq}</div>
    </div>`;
  if (cur) {
    const sp = spots.get(cur.id)!;
    h += `<div class="pan mi-det"><div class="lbl">Mission ${String(c.board.indexOf(cur) + 1).padStart(2, '0')}</div><h2>${esc(cur.name)}</h2>
      <div>${tag(TYPE_NAMES[cur.type], cur.type === 'story' ? 'y' : cur.type === 'hunt' ? 'r' : '')}${cur.diff ? tag('Difficulty ' + starText(stars(c, cur)), cur.diff >= 4 ? 'r' : '') : tag('Low risk', 'g')}</div>
      ${fieldPreview(genTerrain(cur.seed, cur.type === 'scrap'))}
      <div class="lbl">Location</div>${kv('Sector', sp.sector)}${kv('Ground', cur.type === 'scrap' ? 'Junkyard' : 'Open field')}
      ${cur.reason ? `<div class="lbl">Why this fight</div><p class="small">${esc(cur.reason)}</p>` : ''}${c.arb && cur.arbT ? `<div class="lbl">Target</div><p class="small">${cur.arbMain ? '<b>Main story.</b> ' : ''}${cur.arbT === 'A' ? `${esc(blocs(c).A)} only. A win tips the balance towards ${esc(blocs(c).B)}.` : cur.arbT === 'B' ? `${esc(blocs(c).B)} only. A win tips the balance towards ${esc(blocs(c).A)}.` : cur.arbT === 'coalition' ? '<b class="bad">Both blocs, fighting together against you.</b>' : cur.arbT === 'superpower' ? 'The bloc that grew too strong, with its whole army.' : 'Both blocs, who are also fighting each other. A win pulls the balance back towards even.'}</p>` : ''}<div class="lbl">Objective</div><p class="small">${esc(cur.desc)}</p>${storyBox(c, cur)}
      <div class="lbl">Opposition</div><p class="small dim">${intel(c, cur)}</p>${genAlert(c, cur)}${thirdAlert(c, cur)}
      ${cur.final && finalTalk(c) ? `<div class="lbl">Before the battle</div><p class="small">${esc(finalTalk(c))}</p>` : ''}${cur.final ? `<div class="lbl">What it decides</div>${kv('If you win', 'The war is won', 'good')}${kv('If you lose or retreat', 'The war is lost', 'bad')}` : ''}
      <div class="lbl">Pay</div>${kv('On completion', cur.pay ? money(cur.pay) : 'Salvage only', 'good')}${cur.loot ? kv('Reward for winning', lootText(cur, S.c), 'good') : ''}${kv('Road to Ace', tooEasy(c, cur) ? 'Half progress' : 'Full progress', tooEasy(c, cur) ? 'bad' : '')}${tooEasy(c, cur) ? '<p class="small dim">This contract is well below your army\'s level, so it only counts half towards promotions.</p>' : ''}
      <div class="row">${btn('take', cur.id, 'Take mission', 'go', !!c.over, c.over ? 'This run is over' : '')}</div></div>`;
  }
  return h + '</div>';
}
function army(c: Campaign): string {
  const sr = (k: string, v: string | number, cls = '', tip = '') => `<div class="sr"><span${tip ? tipAttr(tip) : ''}>${k}</span><b class="${cls}">${v}</b></div>`;
  const hero = c.heroes.find(q => q.id === S.usel), sq = hero ? undefined : c.squads.find(q => q.id === S.usel) ?? (c.heroes.length ? undefined : c.squads[0]), x = hero ?? (sq ? undefined : c.heroes[0]);
  const list = `<div class="ulist"><div class="lbl">Aces and custom suits ${c.heroes.length}</div>${c.heroes.map(q => `<button class="mrow ${q === x ? 'sel' : ''}" data-a="usel" data-v="${q.id}"><i>★</i><span>${esc(q.pilot.name)}${q.pilot.points > 0 ? ' •' : ''}</span><em>${rankName(q)}</em></button>`).join('')}
    <div class="lbl">Squads ${c.squads.length}/${ECON.maxSquads}</div>${c.squads.map(q => `<button class="mrow ${q === sq ? 'sel' : ''}" data-a="usel" data-v="${q.id}"><i>${q.variant}</i><span>${q.elite ? '★ ' : ''}${esc(q.name)}${leadSquad(c) === q ? ' ◆' : ''}</span><em class="${q.suits < 5 ? 'bad' : ''}">${SQUAD_RANK_NAMES[q.rank]} · ${q.suits}/5</em></button>`).join('')}</div>`;
  const cmd = (e: NonNullable<Squad['elite']>) => { const l = e.lvl ?? 0, nx = CMD_XP[l], pv = l ? CMD_XP[l - 1] : 0, g = e.gains ?? [];
    return `<div class="lbl">Commander</div>${sr(`Cdr ${esc(e.name)}`, `Command level ${l} / ${CMD_XP.length}`)}${nx ? `${sr('To the next level', `${Math.floor(e.xp ?? 0)} / ${nx}`)}${meter((e.xp ?? 0) - pv, nx - pv)}` : ''}${sr('Command reach', `${RULES.auraBase + e.co * RULES.auraPer} m`)}${g.length ? sr('Squad bonus', g.map(k => '+1 ' + STAT_LABEL[k]).join(', ')) : ''}<p class="small dim">A commander steadies units inside the command reach and learns from the squad's battles: each level widens the reach and adds 1 to a squad skill.</p>`; };
  let d = '';
  if (x) {
    const p = x.pilot, nx = p.rank < 5 ? RANK_XP[p.rank + 1] : 0, cap = statCap(p, c);
    d = `<div class="plate left"><b><i class="sw" style="background:${x.suit.col}"></i>${esc(p.name)}</b><div>${tag(rankName(x), 'y')}${tagT(`${LINEAGES[x.suit.lineage].n} Gen ${x.suit.gen}`, frameTip(x.suit.lineage))}${c.lead?.id === x.id ? tagT('Main character', LEAD_TIP, 'y') : ''}${c.lead?.id === x.id && c.lead.mood ? moodTag(c, c.lead.mood.k) : ''}${x.learned ? talentTag(x.learned, 1) : ''}${p.injured ? tag('Injured: misses next mission', 'r') : ''}${x.suit.repair ? tag('Suit being rebuilt', 'r') : ''}${p.traits.map(t => tagT(t, `${t}\n${TRAITS[t]}`, 'g')).join('')}</div></div>
      <div class="cols"><div><div class="lbl">Service</div>${sr('Experience', nx ? `${Math.floor(p.xp)} / ${nx}` : Math.floor(p.xp))}${nx ? meter(p.xp - RANK_XP[p.rank], nx - RANK_XP[p.rank]) : ''}${sr('Kills', p.kills)}${sr('Wage per mission flown', money(aceWage(x, c)))}
        ${p.scars.length ? `<div class="lbl">Scars</div><p>${scarTags(p, 'r', '')}</p>` : ''}
        ${Object.keys(p.triumphs).length ? `<div class="lbl">Triumphs</div><p>${triumphTags(p)}</p>` : ''}
        ${Object.keys(p.feats ?? {}).length ? `<div class="lbl">Deeds</div><p>${featTags(p)}</p>` : ''}
        <div class="lbl">Orders</div><div class="row small"><label>Control <select data-c="heroai" data-h="${x.id}"><option value="0" ${x.set.ai ? '' : 'selected'}>You</option><option value="1" ${x.set.ai ? 'selected' : ''}>AI</option></select></label>
        <label>Pursuit <select data-c="pursuit" data-h="${x.id}">${(['ask', 'judge', 'always', 'never'] as Pursuit[]).map(v => `<option value="${v}" ${x.set.pursuit === v ? 'selected' : ''}>${{ ask: 'Ask me', judge: 'AI decides', always: 'Always chase', never: 'Never chase' }[v]}</option>`).join('')}</select></label>
        <label>Style <select data-c="heroaggr" data-h="${x.id}">${['Careful', 'Normal', 'Reckless'].map((n, i) => `<option value="${i}" ${x.set.aggr === i ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
        <div class="row">${btn('tosuit', x.id, 'Open suit settings')}${c.lead ? '' : S.leadAsk === x.id ? `${(Object.keys(NATURES) as Nature[]).map(k => btn('lead', `${x.id}:${k}`, `Confirm as ${NATURES[k].n}`, 'go', false, NATURES[k].d)).join('')}${btn('leadno', '', 'Cancel')}` : btn('leadask', x.id, 'Make main character', '', false, 'One ace for the whole campaign. They cannot be killed before the final battle.')}</div>${!c.lead && S.leadAsk === x.id ? '<p class="small dim">One ace for the whole campaign. This cannot be changed afterwards. Their nature decides what a loss does to them.</p>' : ''}</div>
      <div><div class="lbl">Pilot stats</div>${STAT_KEYS.map(k => `<div class="sr"><span${tipAttr(STAT_TIP[k])}>${STAT_NAMES[k]}</span><b>${Math.floor(p.stats[k])}${p.points > 0 && p.stats[k] < cap ? ` <button data-a="point" data-v="${x.id}:${k}" title="Spend a free point on ${STAT_NAMES[k]}">+</button>` : ''}</b></div>`).join('')}
        ${p.points > 0 ? `<p class="acc small">${p.points} free stat point${p.points > 1 ? 's' : ''} to place.</p>` : '<p class="small dim">Most points come from how this pilot fights: damage by weapon type, hits taken, shots dodged, flanking. One free point per promotion.</p>'}</div></div>`;
  } else if (sq) {
    const nx = SQUAD_RANK_XP[sq.rank], t = squadStats(sq.gains), g = c.gens[sq.variant], wage = Math.round((ECON.squadWage[sq.rank] * sq.suits) / 5) + (sq.elite ? ECON.eliteWage : 0);
    d = `<div class="plate left"><b>${esc(sq.name)} squad</b><div>${tag(VARIANTS[sq.variant].name)}${tag(`Gen ${g}`, g > 1 ? 'y' : '')}${tag(SQUAD_RANK_NAMES[sq.rank] + (sq.rank ? ' ' + '›'.repeat(sq.rank) : ''), sq.rank >= 3 ? 'g' : '')}${sq.elite ? tag(`★ Cdr ${sq.elite.name}`, 'y') : ''}</div></div>
      <div class="cols"><div><div class="lbl">Strength</div>${sr('Suits', `${sq.suits} / 5`, sq.suits < 5 ? 'bad' : '')}${meter(sq.suits, 5)}${sr('Experience', `${sq.xp}${nx ? ' / ' + nx : ''}`)}${nx ? meter(sq.xp - (sq.rank ? SQUAD_RANK_XP[sq.rank - 1] : 0), nx - (sq.rank ? SQUAD_RANK_XP[sq.rank - 1] : 0)) : ''}${sr('Kills', sq.kills)}${sr('Wage per week', `${money(wage - (sq.elite ? ECON.eliteWage : 0))} paid by your faction` + (sq.elite ? ` + ${money(ECON.eliteWage)} yours` : ''))}
        <div class="lbl">Road to Ace</div>${leadSquad(c) === sq ? `<p class="small">◆ ${esc(c.lead!.name)}, your main character, flies in this squad as an ordinary pilot. This bar is theirs.</p>` : ''}${sq.elite && leadSquad(c) !== sq ? `<p class="small dim">This squad's best pilot is its commander.</p>${cmd(sq.elite)}` : `${sq.elite ? cmd(sq.elite) : ''}${sr(leadSquad(c) === sq ? esc(c.lead!.name) : 'Best pilot', `${Math.min(Math.floor(sq.starXP), PROMOTE_XP)} / ${PROMOTE_XP}`, sq.starXP >= PROMOTE_XP ? 'good' : '')}${meter(Math.min(sq.starXP, PROMOTE_XP), PROMOTE_XP)}<p class="small dim">${c.pending.some(q => q.squadId === sq.id) ? 'Promotion earned. Decide it on the Missions tab.' : 'The squad\'s best pilot earns a promotion at the full bar: a custom suit as an Ace, or command of the squad.'}</p>`}
        <div class="lbl">Orders</div><div class="row">${btn('sqai', sq.id, sq.ai ? 'AI controls' : 'You control', sq.ai ? '' : 'on', false, 'Who gives this squad its orders in battle')}${sq.suits < 5 ? btn('refill', sq.id, `Refill — ${money(refillCost(sq, g))}`) : ''}${btn('disband', sq.id, 'Disband', 'warn')}</div></div>
      <div><div class="lbl">Skills learned in battle</div>${sr('Shooting', t.sh, t.sh > 3 ? 'acc' : '', SQ_TIP.sh)}${sr('Melee', t.me, t.me > 3 ? 'acc' : '', SQ_TIP.me)}${sr('Reaction', t.re, t.re > 3 ? 'acc' : '', SQ_TIP.re)}${sr('Toughness', t.en, t.en > 3 ? 'acc' : '', SQ_TIP.en)}
        <p class="small dim">Three points per level, placed by what the squad did: ranged damage, close combat, fire avoided, hits taken.</p></div></div>`;
  }
  return `<div class="scr-title">Army<small>Units level up from what they do in battle, and so do the enemy's.</small></div><div class="duo army-duo">${list}<div class="pan det">${d || '<p class="dim">No units.</p>'}</div></div>`;
}
function hangar(c: Campaign): string {
  const x = c.heroes.find(q => q.id === S.hsel) ?? c.heroes[0];
  if (!x) return '<p class="dim">No custom suits yet. A squad pilot who earns a promotion can be given one.</p>';
  const p = x.pilot, su = x.suit, f = LINEAGES[su.lineage], sp = suitSpec(p, su), want = lineageOf(p.profile);
  const info = (s: Slot, v: string): { n: string; wt: number; en: number; x: string } => {
    if (s === 'w1' || s === 'w2' || s === 'wm') { if (!v) return { n: 'None', wt: 0, en: 0, x: '' }; const [id, t] = v.split(':'), d = WEAPONS[id]; return { n: d.n + (+t > 1 ? ' ' + mkName(+t) : ''), wt: d.wt, en: d.en, x: `DMG ${Math.round(d.dmg * WEAPON_TIER[+t]!.dmg)} · RNG ${d.rng}${d.two ? ' · Two hands' : ''}${d.cleave ? ` · Cuts ${d.cleave} suits a swing` : ''}${d.d ? `. ${d.d[0].toUpperCase()}${d.d.slice(1)}.` : ''}` }; }
    if (s === 'bp') { if (!v) return { n: 'None', wt: 0, en: 0, x: '' }; const d = BACKPACKS[v]; return { n: d.n, wt: d.wt, en: d.en, x: d.d }; }
    const t = +v, nm = { head: 'Sensor head', gen: 'Generator', legs: 'Thruster legs' }[s] + ' ' + mkName(t);
    if (s === 'head') { const d = PARTS.head[t]!; return { n: nm, wt: d.wt, en: d.en, x: `Aim +${d.acc} · Sight +${d.sight}` }; }
    if (s === 'gen') { const d = PARTS.gen[t]!; return { n: nm, wt: d.wt, en: 0, x: `Output ${d.budget} · Armour +${d.arm}` }; }
    const d = PARTS.legs[t]!; return { n: nm, wt: d.wt, en: d.en, x: `Mobility +${d.mob} · Speed ×${d.spd}` };
  };
  const now = (s: Slot) => (s === 'wm' ? `${su.parts.wm || 'knife'}:${su.parts.wmt ?? 1}` : s === 'w1' ? `${su.parts.w1}:${su.parts.w1t}` : s === 'w2' ? (su.parts.w2 ? `${su.parts.w2}:${su.parts.w2t}` : '') : s === 'bp' ? su.parts.bp || '' : String(su.parts[s]));
  const slotPic = (s: Slot, v: string) => (!v ? null : s === 'w1' || s === 'w2' || s === 'wm' || s === 'bp' ? gearArt(v) : gearArt(s));
  const pills = (i: { wt: number; en: number }) => `<span class="pills">${i.wt ? `<i>WT ${i.wt}</i>` : ''}${i.en ? `<i>EN ${i.en}</i>` : ''}</span>`;
  const slot = (s: Slot, label: string) => {
    const cur = now(s), i = info(s, cur), open = S.slot === s, spPic = slotPic(s, cur);
    if (s === 'w2' && handTied(x)) return `<button class="slot" disabled data-tip="${esc(`${label}\nThe main weapon (${WEAPONS[x.suit.parts.w1].n}) takes both hands.`)}"><span class="ico">${SLOT_ICON[s]}</span><span class="nm">Both hands on the main weapon</span></button>`;
    let r = `<button class="slot ${open ? 'sel' : ''}" data-a="slot" data-v="${s}" aria-expanded="${open}" title="${label}: change part"><span class="ico">${spPic ? `<img src="${spPic}" alt="">` : SLOT_ICON[s]}</span><span class="nm">${esc(i.n)}</span>${pills(i)}</button>`;
    if (open) r += `<div class="opts">${partOptions(c, x, s).map(o => { const q = info(s, o.v), on = o.v === cur, th = slotPic(s, o.v); return `<button class="opt ${on ? 'cur' : ''}" data-a="setpart" data-v="${x.id}|${s}|${o.v}">${th ? `<img class="thumb" src="${th}" alt="">` : ''}<span>${esc(o.label)}${on ? ' — fitted' : ''}${q.x ? `<small>${esc(q.x)}</small>` : ''}</span>${pills(q)}</button>`; }).join('')}</div>`;
    return r;
  };
  const sr = (k: string, v: string | number, cls = '', tip = '') => `<div class="sr"><span${tip ? tipAttr(tip) : ''}>${k}</span><b class="${cls}">${v}</b></div>`;
  const gbar = (k: string, v: number, max: number) => seg(k, `${v} / ${max}`, v, max, v > max ? 'bad' : 'gold');
  const pic = sprite(`portrait-${su.lineage}-g${su.gen}`, `portrait-${su.lineage}`, 'portrait'), art = hangarArt(su.lineage, su.gen), lay = layered(su.lineage, su.parts.w1, su.parts.w2 || '', su.parts.bp || '', `${esc(f.n)} frame, Gen ${su.gen}`);
  const card = (s: Slot, label: string) => { const cur = now(s), i = info(s, cur), gPic = slotPic(s, cur); return `<div class="gcard ${S.slot === s ? 'sel' : ''} ${cur ? '' : 'empty'}"><span class="gi">${gPic ? `<img src="${gPic}" alt="">` : SLOT_ICON[s]}</span><span><small>${label}</small><b>${esc(i.n)}</b></span></div>`; };
  const gearStrip = `<div class="gearstrip">${card('w1', 'Main weapon')}${card('w2', 'Second weapon')}${card('wm', 'Melee weapon')}${card('bp', 'Backpack')}${card('head', 'Head')}${card('gen', 'Generator')}${card('legs', 'Legs')}</div>`;
  let work = '';
  if (su.tunedFor !== p.id) work += btn('retune', x.id, `Retune — ${money(RETUNE_COST)}`, '', false, 'Tuned for another pilot: −2 attack, −2 defence');
  if (su.gen < 3 && want !== su.lineage && want !== 'general') work += btn('refit', `${x.id}:${want}`, `Refit to ${LINEAGES[want].n} frame — ${money(REFIT_COST)}`, '', false, `${p.name} has been fighting like a ${LINEAGES[want].n} pilot`);
  if (gen2Ready(x)) { const l = want === 'general' ? su.lineage : want; work += btn('gen2', `${x.id}:${l}`, `Upgrade to ${LINEAGES[l].n} Gen 2 — ${money(ECON.gen2)}`, 'go'); }
  if (su.gen === 1) for (const k of Object.keys(c.inv).filter(k => k.startsWith('proto_'))) work += btn('proto', `${x.id}:${k.slice(6)}`, `Fit prototype: ${LINEAGES[k.slice(6) as Lineage].n} Gen 2`, 'go');
  // Flagship (Gen 3) suits: say in plain sight what stands in the way, not only on hover.
  let why = '';
  if (su.gen < 3 && !su.pending) {
    const fl = c.heroes.filter(h => h.suit.gen >= 3 || (h.suit.pending?.gen ?? 0) >= 3), poor = c.funds < ECON.gen3, notes: string[] = []; // no limit on flagship suits: the blueprint, the price and the pilot's Piloting are what stand in the way
    for (const l of c.blueprints) work += btn('gen3', `${x.id}:${l}`, `Build flagship: ${LINEAGES[l].n} Gen 3 — ${money(ECON.gen3)}, ${ECON.gen3Weeks} weeks`, 'go', poor, poor ? `A flagship costs ${money(ECON.gen3)}. You have ${money(c.funds)}.` : `Needs Piloting ${LINEAGES[l].req + GEN[3].req}`);
    notes.push(`Flagship suits in your army: ${fl.length}${fl.length ? ` (${fl.map(h => h.pilot.name).join(', ')})` : ''}. There is no limit.`);
    if (su.lineage !== 'general' && !c.blueprints.includes(su.lineage)) notes.push(`You own no ${LINEAGES[su.lineage].n} blueprint, so this suit cannot become a ${LINEAGES[su.lineage].n} Gen 3.`);
    notes.push(c.blueprints.length ? `Blueprints owned: ${c.blueprints.map(l => LINEAGES[l].n).join(', ')}.` : 'You own no blueprints. They are sold under Headquarters & blueprints.');
    if (c.blueprints.length && poor) notes.push(`A flagship costs ${money(ECON.gen3)}. You have ${money(c.funds)}.`);
    why = `<div class="lbl">Flagship (Gen 3)</div>${notes.map(n => `<p class="small dim">${esc(n)}</p>`).join('')}`;
  } else if (su.gen >= 3 && !su.pending) { // a finished flagship can be taken a generation further, and rebuilt in any other style
    const ceil = genCeil(c), up = ECON.genUp[su.gen + 1] ?? 0;
    if (su.gen < ceil) work += btn('upgen', x.id, `Rebuild as Gen ${su.gen + 1} — ${money(up)}`, 'go', c.funds < up, c.funds < up ? `That costs ${money(up)}. You have ${money(c.funds)}.` : `Needs Piloting ${LINEAGES[su.lineage].req + GEN[su.gen + 1]!.req}`);
    const poor = c.funds < ECON.restyle;
    for (const l of Object.keys(LINEAGES) as Lineage[]) if (l !== su.lineage) work += btn('restyle', `${x.id}:${l}`, `Change style: ${LINEAGES[l].n} — ${money(ECON.restyle)}`, '', poor, poor ? `Changing style costs ${money(ECON.restyle)}. You have ${money(c.funds)}.` : `Needs Piloting ${LINEAGES[l].req + GEN[3].req}`);
    why = `<div class="lbl">Flagship style</div><p class="small dim">A flagship can be rebuilt in any other style for ${money(ECON.restyle)}. It keeps its generation and what is fitted, where the new frame can carry it. No blueprint is needed for a change of style.</p><p class="small dim">${su.gen >= ceil ? (ceil >= GEN_MAX ? `Gen ${GEN_MAX} is the newest generation there is.` : `Gen ${ceil} is as far as your workshops can go. Later generations are unlocked with the Machine generation upgrade, between runs.`) : su.gen + 1 >= 6 ? GEN_NEW[su.gen + 1] : `Gen ${su.gen + 1} carries more weight, more armour and newer gear.`}</p>`;
  }
  return `<div class="scr-title">Suit settings<small>${S.slot ? 'Pick a part to fit.' : 'Pick a slot to change its part.'}</small></div>
    ${c.heroes.length > 1 ? `<div class="row ms-pilots">${c.heroes.map(q => btn('hsel', q.id, `<i class="sw" style="background:${q.suit.col}"></i>${esc(q.pilot.name)}`, q === x ? 'on' : '')).join('')}</div>` : ''}
    <div class="ms"><div class="ms-left"><div class="lbl">Weapon</div>${slot('w1', 'Main weapon')}${slot('w2', 'Second weapon')}${slot('wm', 'Melee weapon')}<div class="lbl">Frame parts</div>${slot('head', 'Head')}${slot('gen', 'Generator')}${slot('legs', 'Legs')}<div class="lbl">Backpack</div>${slot('bp', 'Backpack')}
      <p class="small dim">Mk I parts are free to swap. Better parts come from the shop, salvage and scrap runs.</p></div>
    <div class="ms-mid"><div class="plate"><b>${esc(p.name)}</b><div>${tagT(`${f.n} frame`, frameTip(su.lineage))}${tag(`Gen ${su.gen}`, su.gen >= 3 ? 'y' : '')}</div></div>
      <div class="stage">${pic ? `<img class="fig" src="${pic.src}" alt="${esc(f.n)} suit">` : lay ? `<div class="artfig">${lay}${suitOverlay(su.gen, su.parts.bp || '')}</div>${gearStrip}` : art ? `<div class="artfig"><img class="fig art${su.gen >= 7 ? ' od' : ''}" src="${art}" alt="${esc(f.n)} frame, Gen ${su.gen}">${suitOverlay(su.gen, su.parts.bp || '')}</div>${gearStrip}` : suitFigure(su.col, S.slot, su.lineage, su.gen, { w1: su.parts.w1, w1t: su.parts.w1t, w2: su.parts.w2 || '', w2t: su.parts.w2t, bp: su.parts.bp || '', head: su.parts.head, gen: su.parts.gen, legs: su.parts.legs })}<div class="plat"></div></div>
      ${su.repair ? `<p class="bad small">Being rebuilt. Ready in ${su.repair} week${su.repair > 1 ? 's' : ''}.</p>` : ''}${su.pending ? `<p class="acc small">On order: ${LINEAGES[su.pending.lineage].n} Gen ${su.pending.gen}, ${su.pending.weeks} week${su.pending.weeks > 1 ? 's' : ''} to go.</p>` : ''}</div>
    <div class="ms-right"><div class="lbl">Frame</div>${seg('Hit points', sp.hp, sp.hp, BAR_MAX.hp, 'acc')}${seg('Armour', sp.arm, sp.arm, BAR_MAX.arm, 'acc')}${seg('Mobility', sp.mob, sp.mob, BAR_MAX.mob, 'good')}${seg('Speed walk / boost', `${Math.round(sp.walk)} / ${Math.round(sp.boost)}`, sp.boost, BAR_MAX.boost, 'good')}${seg('Sight', sp.sight, sp.sight, BAR_MAX.sight, 'acc')}
      <div class="lbl">Combat</div>${sr('Attack', (sp.attMod >= 0 ? '+' : '') + sp.attMod)}${sr('Defence score', Math.floor(p.stats.re) + sp.mob + sp.defMod)}${sr('Ability', sp.ability && sp.abLvl ? f.abName + (sp.abLvl > 1 ? ' II' : '') : f.ability ? `${f.abName} at Gen 2` : 'None', sp.abLvl ? 'good' : 'dim')}${sp.limiter ? sr('Limiter release', `${LIMITER.t} s, then ${LIMITER.after} s spent`, 'good', `Limiter release\nGen 6 and later.\nFor ${LIMITER.t} s: attack +${LIMITER.att}, defence +${LIMITER.def}, melee damage ×${LIMITER.melee}, other damage ×${LIMITER.shot}, ${Math.round((LIMITER.speed - 1) * 100)}% faster, no heat.\nThen ${LIMITER.after} s spent: attack −${LIMITER.xAtt}, defence −${LIMITER.xDef}, ${Math.round((1 - LIMITER.xSpeed) * 100)}% slower.\nOnce every ${LIMITER.cd} s. In battle: the button, or the G key.`) : ''}${(sp.sgen ?? 0) >= OVERDRIVE.gen ? sr('Overdrive', `${odOf(sp.sgen ?? 7).t} s, every ${odOf(sp.sgen ?? 7).cd} s`, 'good', `Overdrive\nGen 7 and later, stronger each generation. This suit (Gen ${Math.min(10, sp.sgen ?? 7)}):\nFor ${odOf(sp.sgen ?? 7).t} s: ${Math.round((odOf(sp.sgen ?? 7).speed - 1) * 100)}% faster, weapons fire ${odOf(sp.sgen ?? 7).rof} times as fast, defence +${odOf(sp.sgen ?? 7).def}${odOf(sp.sgen ?? 7).locks ? `, ${odOf(sp.sgen ?? 7).locks} more lock-on targets` : ''}, no heat.\nThen Focus drops to ${Math.round(OVERDRIVE.focus * 100)}% and the suit is ${Math.round((1 - OVERDRIVE.xSpeed) * 100)}% slower for ${odOf(sp.sgen ?? 7).after} s.\nThe suit burns red while it runs.\nIn battle: the button, or the H key.`) : ''}${(sp.sgen ?? 0) >= NEURAL.gen ? sr('Neural link', 'Always on', 'good', `Neural link\nGen 8 and later.\nAttack and defence +1 while Focus is above ${Math.round(NEURAL.steps[0] * 100)}%, +2 above ${Math.round(NEURAL.steps[1] * 100)}%.`) : ''}${(sp.sgen ?? 0) >= AWAKEN.gen ? sr('Awakening', `Below ${Math.round(AWAKEN.hp * 100)}% health`, 'good', `Awakening\nGen 9 and later.\nOnce a battle, on its own, when the suit falls below ${Math.round(AWAKEN.hp * 100)}% health: Focus refilled, attack +${AWAKEN.att} and defence +${AWAKEN.def} for ${AWAKEN.t} s.`) : ''}${(sp.sgen ?? 0) >= RESONANCE.gen ? sr('Resonance field', `Once a battle, ${RESONANCE.t} s`, 'good', `Resonance field\nGen 10.\nOnce a battle, for ${RESONANCE.t} s: no ranged shot hits a friendly unit within ${RESONANCE.rad} m of the suit, and enemy units there cannot fire.\nIn battle: the button, or the J key.`) : ''}${(sp.sgen ?? 0) >= SWEEP.gen ? sr('Sweep beam', `Every ${SWEEP.cd} s`, 'good', `Sweep beam\nGen 10.\nA beam ${SWEEP.width} m wide and ${SWEEP.range} m long, aimed where it crosses the most enemy suits. Every enemy in it is destroyed; your own units in it lose ${Math.round(SWEEP.friend * 100)}% of their health.\nThe only weapon that clears the swarm by the hundred.\nIn battle: the button, or the K key.`) : ''}${suitLocks(p, su) ? sr('Target locks', suitLocks(p, su), 'acc', LOCK_TIP) : ''}
      ${su.parts.bp === 'fin' ? sr('Fin barrier', `${FIN.hp} for ${FIN.t} s, every ${FIN.cd} s`, 'good', `Fin barrier\nWhen the suit is hit below ${FIN.at * 100}% of its health, the fin pods close round it: a barrier from every side that takes ${FIN.hp} damage, for ${FIN.t} s. Then ${FIN.cd} s before it can close again.`) : ''}${su.parts.bp === 'map' ? sr('MAP launcher', `${MAP.uses} shells, every ${MAP.cd} s`, 'good', `MAP launcher\nA shell over the thickest group of enemies within ${MAP.range} m: ${MAP.dmg} to everything within ${MAP.rad} m. Your own units there lose ${MAP.friend * 100}% of their health.\nReady after ${MAP.first} s. In battle: the button, or the V key. The AI fires it at ${MAP.aiMin} enemy units or more.`) : ''}${su.parts.bp === 'sat' ? sr('Satellite cannon', 'Once a battle', 'good', `Satellite cannon\nThe suit stands still for ${SAT.charge} s, then fires one beam ${SAT.width} m wide and ${SAT.range} m long: ${SAT.dmg} to every enemy in it. Your own units in it lose ${SAT.friend * 100}% of their health.\nReady after ${SAT.first} s. In battle: the button, or the V key. The AI fires it at ${SAT.aiMin} enemy suits in the line.`) : ''}
      <div class="lbl">Pilot fit</div>${seg(`Piloting needed / ${esc(p.name.split(' ')[0])} has`, `${sp.req} / ${Math.floor(p.stats.pi)}`, Math.floor(p.stats.pi), sp.req, sp.deficit ? 'bad' : 'good')}${sp.deficit ? `<p class="bad small">Too much suit for this pilot: mobility −${sp.deficit}, speed −${sp.deficit * 7}%.</p>` : ''}${su.tunedFor !== p.id ? '<p class="bad small">Tuned for another pilot: −2 attack, −2 defence.</p>' : ''}
      <div class="lbl">Load</div>${gbar('Weight', sp.weight, sp.wl)}${gbar('Generator output', sp.energy, sp.budget)}
      ${traitBox(c, x)}
      <div class="lbl">Workshop</div>${work ? `<div class="row">${work}</div>` : ''}${su.gen === 1 && !gen2Ready(x) ? `<p class="small dim">Gen 2 needs a Legend pilot or 3 triumphs (${p.triumphCount}/3).</p>` : work ? '' : '<p class="small dim">Nothing to build for this suit right now.</p>'}${why}</div></div>`;
}
function factory(c: Campaign): string {
  const blurb: Record<VarKey, string> = { A: 'Machine guns and knives. The all-rounder.', M: 'Heat axes and shields. Closes in and hunts snipers and artillery.', H: 'Gatlings and thick armour. Holds the front.', S: 'Long rifles. Fragile, deadly to heavies, must stand still to fire.', B: 'Indirect cannon fire. Breaks groups and wears down aces.', T: 'Repairs nearby suits and restores ace Focus. Jams enemy legs and weapons, and fires flash shells that blind whoever is near, your own units included.' };
  const inv = Object.keys(c.inv), full = c.squads.length >= ECON.maxSquads;
  const secs: [string, string, string][] = [['build', 'Build squads', `${c.squads.length}/${ECON.maxSquads}`], ['research', 'Research', c.research ? `${c.research.weeks} wk left` : 'Labs free'], ['shop', 'Parts shop', `${c.shop.length} in stock`], ['store', 'Store', `${inv.length} kinds`], ['ship', 'Mothership', SHIP_KEYS.map(k => c.ship?.[k] ?? 1).join('/')], ['hq', 'Headquarters & blueprints', `Level ${c.hq}`]];
  const cur = secs.some(q => q[0] === S.fsel) ? S.fsel : 'build';
  const thumb = (id: string) => { const u = gearArt(id); return u ? `<img class="thumb" src="${u}" alt="">` : ''; };
  const lrow = (name: string, sub: string, right: string) => `<div class="lrow"><div><b>${name}</b>${sub ? `<small>${sub}</small>` : ''}</div><div class="row">${right}</div></div>`;
  let d = '';
  if (cur === 'build') d = `<div class="lbl">Mass-produced squads</div>${VAR_KEYS.map(v => lrow(`${VARIANTS[v].name} squad`, blurb[v] + (c.gens[v] > 1 ? ` Built as Gen ${c.gens[v]}.` : ''), btn('buysq', v, `Build — ${money(VARIANTS[v].price)}`, '', full, full ? 'Your army is at its squad limit' : ''))).join('')}`;
  else if (cur === 'research') d = `<div class="lbl">Mass-produced generations</div><p class="small dim">A new generation upgrades every squad of that type at once. Gen 2: HP +20%, armour +1, damage +10%. Gen 3: HP +40%, armour +2, damage +20%, pilot skill +1.${[4, 5, 6].filter(g => g <= sqTop(c)).map(g => ' ' + SQ_NEW[g]).join('')} Replacement suits cost ${ECON.genRefill * 100}% more per generation. One project at a time.</p>${c.research ? `<p class="acc">In the labs: ${VARIANTS[c.research.variant].name} Gen ${c.research.gen}, ${c.research.weeks} week${c.research.weeks > 1 ? 's' : ''} to go.</p>` : ''}
    ${VAR_KEYS.map(v => { const g = c.gens[v], n = g + 1; return lrow(VARIANTS[v].name, `Now Gen ${g}`, n > sqTop(c) ? `<span class="dim small">${sqTop(c) < SQ_GEN_MAX ? `Top for now: the Mass-production line upgrade opens Gen ${n}` : 'Top generation'}</span>` : btn('research', v, `Research Gen ${n} — ${money(ECON.researchCost[n])}, ${ECON.researchWeeks[n]} weeks`, '', !!c.research, c.research ? 'The labs are busy' : '')); }).join('')}`;
  else if (cur === 'ship') {
    const P = SHIP_PARTS, mk = (n: number) => `Mk ${'I'.repeat(n)}`, sp = shipOf(c);
    const what: Record<ShipKey, (n: number) => string> = {
      hull: n => `${P.hull[n]!.hp.toLocaleString()} health, armour ${P.hull[n]!.arm}`, guns: n => `${P.guns[n]!.dmg} damage a shot, reach ${P.guns[n]!.rng} m`,
      beam: n => `${P.beam[n]!.dmg} to every suit in a line ${P.beam[n]!.width} m wide and ${P.beam[n]!.range} m long, every ${P.beam[n]!.cd} s`, engine: n => `${P.engine[n]!.speed} m/s`, hangar: n => `${P.hangar[n]!.slots} aces can land at once`,
    };
    d = `<div class="lbl">Mothership</div>${shipPic(c)}<p class="small">In battle the mothership can be selected and moved (slowly), and fires its main cannon along the line where it hits the most enemy suits. Your own units in that line are hurt too. If it is sunk the battle is lost and the repairs cost ${money(shipRepair(c))}.</p>
      ${SHIP_KEYS.map(k => { const lv = c.ship?.[k] ?? 1, top = lv >= 3, price = top ? 0 : P[k][lv + 1]!.price, poor = c.funds < price; return lrow(`${SHIP_NAMES[k]} ${mk(lv)}`, `${what[k](lv)}${top ? '' : ` · next: ${what[k](lv + 1)}`}`, top ? '<span class="dim small">Best there is</span>' : btn('shippart', k, `${mk(lv + 1)} — ${money(price)}`, '', poor, poor ? `That costs ${money(price)}. You have ${money(c.funds)}.` : '')); }).join('')}
      <p class="small dim">Upkeep ${money(shipUpkeep(c))} a week: every Mk above the first adds ${money(SHIP_RULES.upkeep)}. Speed ${sp.speed} m/s.</p>`;
  }
  else if (cur === 'shop') d = `<div class="lbl">This week's stock</div>${c.shop.map(q => lrow(thumb(q.id) + esc(itemName(q.id)), '', `<b class="price">${money(itemPrice(q.id))}</b>${btn('buy', q.id, 'Buy')}`)).join('') || '<p class="dim">Sold out until next week.</p>'}<p class="small dim">Parts are fitted in the Hangar.</p>`;
  else if (cur === 'store') d = `${capturedPanel(c)}${workshopPanel(c, lrow, thumb)}<div class="lbl">In store</div>${inv.filter(k => !k.startsWith('wp_')).map(k => lrow(thumb(k) + esc(itemName(k)), `×${c.inv[k]} owned`, btn('sell', k, `Sell one — ${money(itemPrice(k) * ECON.sell)}`))).join('') || '<p class="dim">Empty.</p>'}`;
  else d = `<div class="lbl">Headquarters</div><p>Level ${c.hq}: ${c.hq} ${c.hq > 1 ? 'aces' : 'ace'} can fly in one mission. You can keep as many aces as you like. ${c.hq < ECON.hqMax ? btn('hq', '', `Upgrade — ${money(hqCost(c))}`) : 'Top level.'}</p><div class="lbl">Flagship blueprints</div><p>${c.blueprints.length ? `Owned: ${c.blueprints.map(l => tag(LINEAGES[l].n + ' Gen 3', 'y')).join('')}<br>` : ''}
    ${c.bpOffer ? `On offer: <b>${LINEAGES[c.bpOffer].n} Gen 3 blueprint</b> — ${money(ECON.blueprint)}. Once owned, the factory can build that flagship for an ace (Hangar). ${btn('bp', '', 'Buy blueprint')}` : c.week < 6 ? '<span class="dim">No one is selling flagship blueprints yet. Check back from week 6.</span>' : '<span class="dim">Nothing on offer.</span>'}</p>`;
  return `<div class="scr-title">Factory &amp; shop<small>Funds ${money(c.funds)}</small></div><div class="duo"><div class="ulist">${secs.map(q => `<button class="mrow ${q[0] === cur ? 'sel' : ''}" data-a="fsel" data-v="${q[0]}"><i>▸</i><span>${q[1]}</span><em>${q[2]}</em></button>`).join('')}</div><div class="pan det">${d}</div></div>`;
}
function rivals(c: Campaign): string {
  const act = c.rivals.filter(x => x.status === 'active'), dead = c.rivals.filter(x => x.status === 'dead'), all = [...act, ...dead];
  const head = `<div class="scr-title">Rivals<small>Enemy aces who survive a battle come back changed: adapted to how they lost, or with better weapons in the style they won with. Kill one and someone close to them may come for revenge. The better the ace, the more likely. Ordinary pilots have people too: now and then one trains to become an ace, asks to join you, or joins the third force.</small></div>`;
  if (!all.length) return head + '<p class="dim">No known enemy aces.</p>';
  const x = all.find(q => q.id === S.rsel) ?? all[0], p = x.pilot;
  const row = (q: Hero) => `<button class="mrow ${q === x ? 'sel' : ''}" data-a="rsel" data-v="${q.id}"><i class="sw" style="background:${q.suit.col}"></i><span>${esc(q.pilot.name)}</span><em>${q.status === 'dead' ? 'Dead' : q.scouted ? rankName(q) : 'Never fought'}</em></button>`;
  const sr = (k: string, v: string | number) => `<div class="sr"><span>${k}</span><b>${v}</b></div>`;
  const d = `<div class="plate left"><b><i class="sw" style="background:${x.suit.col}"></i>${esc(p.name)}</b><div>${x.status === 'dead' ? tag('Dead', 'r') : tag(rankName(x), 'y')}${x.third ? tagT('Third force', 'Third force\nBelongs to neither army. Breaks into battles and attacks both sides, in a machine far better than a squad suit. Leaves when badly hurt. Shoot one down and its Mk III weapon is yours.', 'r') : ''}${x.status === 'active' && p.injured ? tag(x.avenges && !x.scouted ? 'In training' : 'Recovering', 'g') : ''}${x.avenges ? tagT('Avenger', 'Avenger\nTook the field after you killed someone close to them. Turns up in contracts twice as often.', 'r') : ''}${x.scouted ? tag(`${LINEAGES[x.suit.lineage].n} Gen ${x.suit.gen}`) : tag('Never fought')}</div></div>
    ${x.avenges ? `<p class="small">${esc(x.avenges.name ? `Avenging ${x.avenges.name}, their ${x.avenges.rel}, killed in week ${x.avenges.week} by ${x.avenges.by || 'your army'}.` : `Avenging their ${x.avenges.rel}, an enemy ${x.avenges.unit} pilot killed in week ${x.avenges.week} by ${x.avenges.by || 'your army'}.`)}</p>` : ''}
    ${x.scouted ? `<div class="cols"><div><div class="lbl">Known stats</div>${sr('Reaction', Math.floor(p.stats.re))}${sr('Shooting', Math.floor(p.stats.sh))}${sr('Melee', Math.floor(p.stats.me))}
      <div class="lbl">Known kit</div><p class="small">${[`${WEAPONS[x.suit.parts.w1].n} ${mkName(x.suit.parts.w1t)}`, ...(x.suit.parts.w2 ? [`${WEAPONS[x.suit.parts.w2].n} ${mkName(x.suit.parts.w2t)}`] : []), ...(x.suit.parts.bp ? [BACKPACKS[x.suit.parts.bp].n] : [])].join(', ')}</p>
      ${p.scars.length ? `<div class="lbl">Scars</div><p>${scarTags(p, 'g', 'r')}</p>` : ''}
      ${Object.keys(p.triumphs).length ? `<div class="lbl">Triumphs</div><p>${triumphTags(p)}</p>` : ''}</div>
      <div><div class="lbl">History</div>${x.history.length ? `<ul class="small">${x.history.slice(-8).map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : '<p class="small dim">Nothing yet.</p>'}</div></div>` : '<p class="dim">No intel until you meet them in battle.</p>'}`;
  return `${head}<div class="duo"><div class="ulist">${act.length ? `<div class="lbl">Active ${act.length}</div>${act.map(row).join('')}` : ''}${dead.length ? `<div class="lbl">Fallen ${dead.length}</div>${dead.map(row).join('')}` : ''}</div><div class="pan det">${d}</div></div>`;
}
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
/** The feeling the main character carries, with what it does in battle. */
const moodTag = (c: Campaign, k: string) => { const m = moodOf(c, k); return m ? tagT(m.n, `${m.n}\nAttack ${signed(m.att)}, defence ${signed(m.def)} in the next missions they fly.`, m.att < 0 || (m.att === 0 && m.def < 0) ? 'r' : 'g') : ''; };
const END_LINE = { died: 'Killed in action on the last line.', won: 'The war is won, and they lived to see it.', lost: 'The war is lost, and they lived to see it.' };
/** The main character's life so far: who they are, who they are close to, what they feel, and everything the campaign has written about them. */
/** Fight reviews, newest first: one fold per battle, the moments inside. */
function fightList(fs: Fight[] | undefined): string {
  if (!fs?.length) return '';
  return `<div class="lbl">Review the fight ${fs.length}</div>${[...fs].reverse().map(f => `<details class="fold"><summary><span>Week ${f.w}</span> · <span>${esc(f.m)}</span></summary>${f.lines.map(t => `<p class="small">${esc(t)}</p>`).join('')}${f.style ? `<p class="small dim">${esc(f.style)}</p>` : ''}</details>`).join('')}`;
}
function lifePage(c: Campaign): string {
  const L = fullLead(c)!, h = leadHero(c), sq = leadSquad(c), N = L.n!, nat = NATURES[(L.nature ?? 'ice') as Nature], held = Object.entries(L.talents ?? {});
  const friends = Object.values(L.bonds!).filter(b => b.n >= FRIEND).sort((a, b) => b.n - a.n);
  const sr = (k: string, v: string | number) => `<div class="sr"><span>${k}</span><b>${v}</b></div>`;
  const now = L.fell ? `Killed in week ${L.fell}` : h ? `${rankName(h)}, ${LINEAGES[h.suit.lineage].n} Gen ${h.suit.gen}` : sq ? `Pilot in ${esc(sq.name)} squad` : 'No longer with the army';
  return `<div class="lbl">Story of ${esc(L.name)}</div><h2>${lifeTitle(c)}</h2>${L.end ? `<p>${END_LINE[L.end.how]}</p>` : ''}
    <div class="cols"><div>${sr('Now', now)}${sr('Nature', tagT(nat.n, `${nat.n}\n${nat.d}`))}${(L.life ?? 1) > 1 ? sr('Line', `Life ${L.life}, after ${esc(L.heirOf ?? '')}`) : ''}${L.mentor ? sr('Teacher', esc(L.mentor.name)) : ''}${sr('Kind of human', `${HUMAN.names[L.type ?? 0]} · ${HUMAN.spec[L.type ?? 0]} level ${leadLevel(c)}`)}${L.suit ? sr('Successor machine', `${LINEAGES[L.suit.lineage].n} frame, Gen ${L.suit.gen}, when they earn a suit`) : ''}${sr('Feeling', L.mood ? moodTag(c, L.mood.k) : 'Steady')}</div>
    <div>${sr('Missions flown', N.missions)}${sr('Kills', N.kills)}${sr('Times shot down', N.downs)}</div></div>
    <div class="lbl">Talents ${held.length}/${TALENT_CAP}</div><p>${held.length ? held.map(([k, lv]) => talentTag(k, lv)).join(' ') : '<span class="small dim">None yet.</span>'}</p><p class="small dim">More are won as contract rewards. The same talent again raises its level.${h ? '' : ' Most start to work once they are an Ace.'}</p>
    ${fusionBox(c)}
    ${L.end ? `<div class="row">${btn('nextlife', '', 'Start the next life', 'go', false, 'A new campaign. A successor inherits a version of the talents')}</div><p class="small dim">A successor takes up the fight in a new campaign and inherits a version of these talents.</p>` : ''}
    ${fightList(L.fights)}
    ${c.past?.length ? `<div class="lbl">Before them in this war</div>${c.past.map(l => `<div class="sr"><span>${esc(l.name)} · ${l.title}</span><b>killed in week ${l.week}</b></div>`).join('')}` : ''}
    <div class="lbl">Friends</div>${friends.length ? `<p>${friends.map(b => tag(`${b.name} · ${b.n} missions${b.lost ? ` · killed in week ${b.lost}` : ''}`, b.lost ? 'r' : 'g')).join(' ')}</p>` : `<p class="small dim">${gift(c, 'loner') ? 'A lone wolf makes no friends.' : `Nobody yet. Flying ${FRIEND} missions with the same ace, or under the same commander, makes a friend.`}</p>`}
    <div class="lbl">Their story</div>${L.story!.length ? `<ul class="small">${L.story!.map(e => `<li><span>Week ${e.w}:</span> <span>${esc(e.t)}</span></li>`).join('')}</ul>` : '<p class="small dim">Nothing written yet.</p>'}`;
}
/** Shown once, when the main character's story is over: they died, or the war was decided. */
function ending(c: Campaign): string {
  return `<div class="page"><div class="scr-title" style="margin-top:14px">The end of a story<small>${c.over === 'lost' ? 'The war is lost.' : c.won ? 'The war is won.' : 'The war goes on without them.'}</small></div>
    <div class="pan det">${lifePage(c)}<div class="row">${btn('endok', '', c.over === 'lost' ? 'Close' : 'Back to base', 'go')}</div><p class="small dim">Their story stays in the Log. A new campaign starts a new life.</p></div></div>`;
}
const LEAN = { blood: 'Blood', mercy: 'Mercy', even: 'Undecided' };
/** The war record: what the way you fight adds up to, what it does now, and what the next step brings. */
function warRecord(c: Campaign): string {
  const r = c.record ?? { blood: 0, mercy: 0, met: 0, hunted: 0 }, fx = recordEffects(c), pct = (n: number) => `${Math.round(n * 100)}%`;
  const sr = (k: string, v: string | number) => `<div class="sr"><span>${k}</span><b>${v}</b></div>`;
  const next = (have: number, step: number, lvl: number) => (lvl >= ECON.recMax ? 'At its highest.' : `${step - (have % step)} more for the next step.`);
  const lead = c.lead ? (c.lead.fell ? `${esc(c.lead.name)}, killed in week ${c.lead.fell}` : `${esc(c.lead.name)}, since week ${c.lead.since}`) : 'Not named yet';
  return `<div class="lbl">War record</div><p class="small dim">Every contract adds to this. It decides who comes after you, who comes over to you, and how the story contracts read.</p>
    ${sr('The record leans towards', LEAN[fx.lean])}${sr('Main character', lead)}${c.lead ? '' : '<p class="small dim">Name one ace as the main character on the Army screen.</p>'}
    <div class="cols"><div><div class="lbl">Blood ${r.blood}</div><p class="small">From enemy suits destroyed (1 for every 10) and enemy aces killed (3 each).</p>${sr('Step', `${fx.blood} of ${ECON.recMax}`)}${sr('Avengers more likely by', pct(fx.avenge))}${sr('Relatives of fallen pilots step forward', `${pct(fx.kin - 1)} more often`)}<p class="small dim">${next(r.blood, ECON.recBlood, fx.blood)}</p></div>
    <div><div class="lbl">Mercy ${r.mercy}</div><p class="small">From enemy suits captured (1 each), enemy aces driven off and left alive (2 each) and newcomers taken in (3 each).</p>${sr('Step', `${fx.mercy} of ${ECON.recMax}`)}${sr('Share of relatives who ask to join you', pct(Math.min(0.9, ECON.kinJoin + fx.join)))}<p class="small dim">${next(r.mercy, ECON.recMercy, fx.mercy)}</p></div></div>
    <div class="lbl">Third force</div>${sr('Broke into your battles', r.met)}${sr('Its aces you shot down', r.hunted)}${sr('It comes for you', fx.third > 1 ? `${pct(fx.third - 1)} more often` : 'No more than for anyone')}`;
}
function log(c: Campaign): string {
  const weeks = [...c.log].reverse().slice(0, 14), cur = (S.lsel === 'life' && c.lead) || S.lsel === 'record' || S.lsel === 'memorial' || S.lsel === 'save' || weeks.some(l => 'w' + l.week === S.lsel) ? S.lsel : weeks.length ? 'w' + weeks[0].week : 'save';
  const w = weeks.find(l => 'w' + l.week === cur);
  let d = '';
  if (w) d = `<div class="lbl">Week ${w.week}</div><div class="sr"><span>Week's result</span><b class="${w.net < 0 ? 'bad' : 'good'}">${w.net >= 0 ? '+' : ''}${money(w.net)}</b></div><ul class="small">${w.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`;
  else if (cur === 'life') d = lifePage(c);
  else if (cur === 'record') d = warRecord(c);
  else if (cur === 'memorial') d = `<div class="lbl">Memorial</div>${c.memorial.length ? `<ul class="small">${c.memorial.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : '<p class="dim">No one lost.</p>'}`;
  else d = `<div class="lbl">Save</div><p class="small dim">The game saves in this browser after every week. Copy this code to move the campaign to another device.</p><textarea readonly id="exp">${esc(btoa(unescape(encodeURIComponent(JSON.stringify(c)))))}</textarea><div class="row">${btn('copy', '', 'Copy save code')}</div>
      <div class="lbl">Difficulty</div><div class="row">${btn('easy', '0', 'Normal', c.easy ? '' : 'on')}${btn('easy', '1', 'Easier', c.easy ? 'on' : '', false, 'A quarter fewer enemy squads in every mission')}</div>
      <div class="lbl">Campaign</div><div class="row">${btn('tomenu', '', 'Main menu')}${btn('abandon', '', 'Abandon campaign', 'warn')}</div>`;
  return `<div class="scr-title">Log<small>What happened each week, who was lost, and your save.</small></div><div class="duo"><div class="ulist"><div class="lbl">Records</div>${c.lead ? `<button class="mrow ${cur === 'life' ? 'sel' : ''}" data-a="lsel" data-v="life"><i>◆</i><span>Story of ${esc(c.lead.name)}</span><em>${fullLead(c)!.story!.length}</em></button>` : ''}<button class="mrow ${cur === 'record' ? 'sel' : ''}" data-a="lsel" data-v="record"><i>▸</i><span>War record</span><em>${LEAN[recordEffects(c).lean]}</em></button><button class="mrow ${cur === 'memorial' ? 'sel' : ''}" data-a="lsel" data-v="memorial"><i>▸</i><span>Memorial</span><em>${c.memorial.length}</em></button><button class="mrow ${cur === 'save' ? 'sel' : ''}" data-a="lsel" data-v="save"><i>▸</i><span>Save and settings</span><em></em></button>
    <div class="lbl">Weeks</div>${weeks.map(l => `<button class="mrow ${'w' + l.week === cur ? 'sel' : ''}" data-a="lsel" data-v="w${l.week}"><i>${String(l.week).padStart(2, '0')}</i><span>Week ${l.week}</span><em class="${l.net < 0 ? 'bad' : ''}">${l.net >= 0 ? '+' : ''}${money(l.net)}</em></button>`).join('') || '<p class="small dim">Nothing yet.</p>'}</div><div class="pan det">${d}</div></div>`;
}
/** The commander's directives: the order AI-controlled units open every battle with. */
const ORDERS: [Stance | 'mission', string, string][] = [['mission', 'Follow the mission', 'Auto'], ['advance', 'Advance', 'Front'], ['hold', 'Hold the line', 'Defend'], ['protect', 'Escort the ship', 'Guard'], ['allout', 'All-out attack', 'Blitz']];
/** Left of the bridge: every ace with their suit, then the squads on standby. */
function roster(c: Campaign): string {
  const on = (id: string) => (S.tab === 'hangar' && (S.hsel || c.heroes[0]?.id) === id) || (S.tab === 'army' && S.usel === id);
  const state = (h: Hero) => h.pilot.injured > 0 ? ['Injured', 'bad'] : h.suit.repair > 0 ? ['In repair', 'warn'] : h.pilot.points > 0 ? [`${h.pilot.points} points`, 'y'] : h.suit.gen >= 3 ? ['Flagship', 'y'] : ['Ready', ''];
  const aces = c.heroes.map(h => { const art = hangarArt(h.suit.lineage, h.suit.gen), [st, cls] = state(h);
    return `<button class="rcard ${on(h.id) ? 'sel' : ''}" data-a="roster" data-v="${h.id}"><span class="rthumb">${art ? `<img src="${art}" alt="">` : `<i class="sw" style="background:${h.suit.col}"></i>`}</span><span class="rtxt"><b>${h.id === c.lead?.id ? '◆ ' : ''}${esc(h.pilot.name)}</b><small>${LINEAGES[h.suit.lineage].n} · Gen ${h.suit.gen}</small></span><em class="${cls}">${st}</em></button>`; }).join('');
  const sq = c.squads.map(q => `<button class="rsq ${on(q.id) ? 'sel' : ''}" data-a="roster" data-v="${q.id}"><i>${q.variant}</i><span>${q.elite ? '★ ' : ''}${esc(q.name)}${leadSquad(c) === q ? ' ◆' : ''}</span><em class="${q.suits < 5 ? 'bad' : ''}">${q.suits}/5 · ${SQUAD_RANK_NAMES[q.rank]}</em></button>`).join('');
  return `<div class="pan b-roster"><div class="lbl">Aces <span>${c.heroes.filter(heroReady).length} ready</span></div>${aces || `<p class="small dim">No aces yet. A squad's best pilot is offered a custom suit on the Road to Ace.</p>`}
    <div class="lbl">Squads on standby <span>${c.squads.length}/${ECON.maxSquads}</span></div><div class="rsqs">${sq}</div><div class="rstrip" aria-label="Roster">${aces}${sq}</div></div>`;
}
/** What needs the commander's attention, then last week's report. */
function comms(c: Campaign): string {
  const out: [string, string, string][] = [], ready = c.heroes.filter(h => h.pilot.points > 0), hurt = c.heroes.filter(h => h.pilot.injured > 0 || h.suit.repair > 0), short = c.squads.filter(s => s.suits < 5), cap = Object.values(c.captured ?? {}).reduce((a, n) => a + n, 0);
  if (c.final) out.push(['Operations', 'The final battle is on the board. Win it and the war is won.', 'bad']);
  for (const p of c.pending) out.push(['Operations', `${p.name} is ready for promotion.`, 'warn']);
  for (const h of ready) out.push(['Hangar', `${h.pilot.name} has ${h.pilot.points} free stat points.`, 'warn']);
  for (const h of hurt) out.push(['Hangar', h.pilot.injured > 0 ? `${h.pilot.name} is injured and sits out the next mission.` : `${h.pilot.name}'s suit is in repair.`, '']);
  if (short.length) out.push(['Hangar', `${short.length} squads are below 5 suits.`, '']);
  if (cap) out.push(['Hangar', `${cap} captured suits are waiting in the store.`, '']);
  if (c.board.some(m => m.third?.length)) out.push(['Radar', 'The third force has been sighted near one of this week\'s contracts.', 'bad']);
  const w = c.log[c.log.length - 1]; if (w) for (const l of w.lines.slice(0, 4)) out.push([`Week ${w.week}`, l, 'dim']);
  return `<div class="pan b-comms"><div class="lbl">Bridge comms</div>${out.length ? out.map(([k, t, cls]) => `<div class="comm ${cls}"><i>${k}</i>${esc(t)}</div>`).join('') : '<p class="small dim">All quiet.</p>'}</div>`;
}
/** Right of the bridge: the directive for AI units, the mothership, and the comms. */
function bridgeSide(c: Campaign): string {
  const cur = c.order ?? 'mission', sp = shipOf(c), lv = sp.lv, mk = (n = 1) => `Mk ${'I'.repeat(Math.max(1, n))}`;
  return `<div class="pan b-orders"><div class="lbl">Commander directive</div>${ORDERS.map(([k, n, s]) => `<button class="ord ${k === cur ? 'on' : ''}" data-a="order" data-v="${k}" aria-pressed="${k === cur}"><b>${n}</b><i>${s}</i></button>`).join('')}<p class="small dim">${cur === 'mission' ? 'Your AI-controlled units open each battle on the order that suits the mission: take the objective, hold the line, or advance.' : 'Your AI-controlled units open every battle on this order, whatever the mission. Salvage runs still start on the salvage.'} It can be changed during the battle.</p></div>
    <div class="pan b-ship"><div class="lbl">Mothership</div>${shipPic(c)}<div class="sr"><span>Hull</span><b>${mk(lv?.hull)} · ${sp.hp.toLocaleString()}</b></div><div class="sr"><span>Main cannon</span><b>${lv?.beam ? mk(lv.beam) : 'None'}</b></div><div class="sr"><span>Hangar</span><b>${sp.slots} aces</b></div><div class="sr"><span>Upkeep</span><b>${money(shipUpkeep(c))} a week</b></div>${btn('toship', '', 'Refit the ship')}</div>
    ${comms(c)}`;
}
function base(c: Campaign): string {
  const f = FACTIONS[c.faction], body = ({ missions, army, hangar, factory, rivals, log } as Record<string, (c: Campaign) => string>)[S.tab](c);
  const tabs = (cls: string) => `<div class="tabs ${cls}">${TABS.map(t => btn('tab', t[0], t[1] + (t[0] === 'missions' && c.pending.length ? ' •' : t[0] === 'army' && c.heroes.some(h => h.pilot.points > 0) ? ' •' : t[0] === 'factory' && Object.values(c.captured ?? {}).some(n => n > 0) ? ' •' : ''), S.tab === t[0] ? 'on' : '')).join('')}</div>`;
  return `<div class="page bridge-page"><div class="bar-top"><div class="hdr"><span class="cond-pill">${c.final ? 'CONDITION // FINAL BATTLE' : 'CONDITION // SORTIE READY'}</span><b class="b-title">${esc(c.name)} <span>// Bridge</span></b><div class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i></div><span class="dim fac-n"><i class="sw" style="background:${f.col}"></i><span class="fac">${f.n}</span></span><span class="spacer"></span><span class="kv"><i>Week</i>${String(c.week).padStart(2, '0')}</span><span class="kv ${c.funds < 0 ? 'bad' : ''}"><i>Funds</i>${money(c.funds)}</span><span class="kv"><i>Squads</i>${c.squads.length}/${ECON.maxSquads}</span>${c.war ? `<span class="kv"><i>War</i>${c.war}</span>` : ''}${langBtn()}${themeBtn()}</div>${tabs('t-top')}</div>
    <div class="bridge"><aside class="b-left">${roster(c)}</aside>
      <section class="b-main">${tabs('t-main')}<div class="b-body">${body}</div></section>
      <aside class="b-right">${bridgeSide(c)}</aside></div></div>`;
}
function brief(c: Campaign, m: Mission): string {
  const n = S.sel.squads.length + S.sel.heroes.length, going = c.heroes.filter(h => S.sel.heroes.includes(h.id)), pay = going.reduce((a, h) => a + aceWage(h, c), 0);
  const pick = (id: string, on: boolean, ok: boolean, mark: string, name: string, note: string, bad = false) => `<label class="mrow pick ${on ? 'sel' : ''} ${ok ? '' : 'off'}"><input type="checkbox" data-c="pick" data-h="${id}" ${on ? 'checked' : ''} ${ok ? '' : 'disabled'}><span><i>${mark}</i> ${name}</span><em class="${bad ? 'bad' : ''}">${note}</em></label>`;
  return `<div class="page"><div class="scr-title" style="margin-top:14px">Briefing<small>Choose who goes. You place them on the map next.</small></div><div class="duo wide">
    <div class="ulist"><div class="lbl">Who goes ${n}/20</div>${c.heroes.map(h => { const ok = heroReady(h); return pick(h.id, S.sel.heroes.includes(h.id), ok, '★', esc(h.pilot.name), ok ? `${rankName(h)} · ${h.set.ai ? 'AI' : 'you'} · ${money(aceWage(h, c))}` : h.pilot.injured ? 'Injured' : 'Suit being rebuilt', !ok); }).join('')}
      ${c.heroes.length ? `<p class="small dim">Aces going: ${going.length} of ${c.hq} places. Their pay for this mission: ${money(pay)}. Aces left at the base are not paid.</p>` : ''}
      ${c.squads.map(q => pick(q.id, S.sel.squads.includes(q.id), q.suits > 0, q.variant, (q.elite ? '★ ' : '') + esc(q.name), `${SQUAD_RANK_NAMES[q.rank]} · ${q.suits}/5 · ${q.ai ? 'AI' : 'you'}`, q.suits < 5)).join('')}
      <p class="small dim">Control (AI or you) can be changed per card during the battle.</p></div>
    <div class="pan det"><div class="lbl">${TYPE_NAMES[m.type]}</div><h2>${esc(m.name)}</h2><div>${m.diff ? tag('Difficulty ' + starText(stars(c, m)), m.diff >= 4 ? 'r' : '') : tag('Low risk', 'g')}${m.pay ? tag(`Pays ${money(m.pay)}`, 'g') : ''}</div>
      ${fieldPreview(genTerrain(m.seed, m.type === 'scrap')).replace('class="field"', 'class="field big"')}<p class="small dim">Your ship starts on the left, the enemy on the right.</p>
      <div class="lbl">Objective</div><p>${esc(m.desc)}</p>${storyBox(c, m)}<div class="lbl">Opposition</div><p class="small dim">${intel(c, m)}</p>${genAlert(c, m, S.sel.squads)}${thirdAlert(c, m)}
      <div class="row">${btn('back', '', 'Back')}${btn('deploy', '', 'Go to deployment', 'go', n === 0, n === 0 ? 'Pick at least one unit' : '')}</div></div></div></div>`;
}
/** Weapon parts from the wrecks, sold to the shop's workshop: enough of one weapon and its Mk II, then Mk III, is on sale every week, in every run after. */
function workshopPanel(c: Campaign, lrow: (a: string, b: string, cc: string) => string, thumb: (k: string) => string): string {
  const parts = Object.keys(c.inv).filter(k => k.startsWith('wp_')), done = Object.keys(c.wres ?? {}).filter(w => !parts.includes('wp_' + w));
  if (!parts.length && !done.length) return '';
  const prog = (w: string) => { const n = c.wres?.[w] ?? 0; return n >= WRES.mk3 ? 'Mk II and Mk III on sale' : n >= WRES.mk2 ? `Mk II on sale · Mk III ${n}/${WRES.mk3}` : `Mk II ${n}/${WRES.mk2}`; };
  return `<div class="lbl">Weapon research</div><p class="small dim">Weapon parts come from enemy suits destroyed in a won battle. Sold to the shop's workshop, they pay ${money(WRES.pay)} each and teach it to make that weapon better: ${WRES.mk2} parts and its Mk II is on sale every week, ${WRES.mk3} and Mk III too. What it learns stays for every run after, and researched weapons turn up whole after battles more often.</p>
    ${parts.map(k => { const w = k.slice(3), n = c.inv[k]; return lrow(thumb(`w_${w}_1`) + esc(itemName(k)), `×${n} · ${prog(w)}`, btn('sellwp', w, `Sell ${n} — ${money(n * WRES.pay)}`)); }).join('')}${done.map(w => lrow(thumb(`w_${w}_1`) + esc(WEAPONS[w]?.n ?? w), prog(w), '')).join('')}`;
}
/** Gen 8+ suit traits in the Hangar, with the weekly paid redraw. */
function traitBox(c: Campaign, h: Hero): string {
  const n = traitCount(h.suit.gen);
  if (!n) return h.suit.gen >= 6 ? `<p class="small dim">From Gen 8 a suit has a trait of its own (Gen 9 two, Gen 10 three).</p>` : '';
  const tr = suitTraits(h.pilot, h.suit), cost = TRAIT_ROLL * n, used = h.suit.traitWeek === c.week, why = used ? 'Already drawn again this week: once after each mission' : c.funds < cost ? `That costs ${money(cost)}. You have ${money(c.funds)}.` : '';
  return `<div class="lbl">Suit traits · Gen ${h.suit.gen}</div>${tr.map(k => `<div class="sr"><span>${SUIT_TRAITS[k].n}</span><b class="small">${SUIT_TRAITS[k].d}</b></div>`).join('')}<div class="row">${btn('rolltraits', h.id, `Draw again — ${money(cost)}`, '', !!why, why)}</div><p class="small dim">All ${n} are drawn again together, once after each mission.</p>`;
}
/** The fused talents: found recipes shown in full, the rest as question marks, so there is something to look for. */
function fusionBox(c: Campaign): string {
  const found = new Set([...(loadMeta().fused ?? []), ...(c.fused ?? [])]), held = fullLead(c)?.talents ?? {};
  const row = (k: string) => { const T = TALENTS[k], [a, b] = T.from!; if (!found.has(k)) return `<div class="sr"><span class="dim">??? + ??? → ???</span><b class="dim">Not found yet</b></div>`; const near = (q: string) => `<span>${TALENTS[q].n}</span>${held[q] ? ` <small class="dim">${held[q]}/${TALENTS[q].max}</small>` : ''}`; return `<div class="sr"><span>${near(a)} + ${near(b)} → ${talentTag(k, 1)}</span><b>${held[k] ? 'Held' : 'Found'}</b></div>`; };
  return `<details class="fold"${S.fuseOpen ? ' open' : ''}><summary data-a="fuseopen"><span>Fused talents · ${found.size}/${FUSED.length} found</span></summary><p class="small dim">Two talents that both reach their highest level can fuse into one stronger talent and free a place. Which ones fuse is found by doing it; once found, a recipe stays shown in every run.</p>${FUSED.map(row).join('')}</details>`;
}
/** A fusion just happened: say so once, and remember the recipe for every run after. */
function announceFusions(c: Campaign | null) {
  if (!c?.fuseNew?.length) return;
  const m = loadMeta(); m.fused = [...new Set([...(m.fused ?? []), ...c.fuseNew])]; saveMeta(m);
  const msg = c.fuseNew.map(k => `New fused talent: ${TALENTS[k].n}`).join(' · ');
  c.fuseNew = []; S.toast = msg; setTimeout(() => { if (S.toast === msg) { S.toast = ''; render(); } }, 4000);
}
const LEAD_TIP = 'Main character\nThe pilot whose life this run follows.\nThey can be killed in any battle, like anyone else.\nIf they are, someone close to them takes up the fight and inherits a version of their talents.';
const FEAT_TIP: Record<string, string> = {
  acekill: 'Shot down a named enemy ace.', brink: 'Ended a battle below 20% suit health, or was shot down and lived.', kills: `Reached ${RULES.killFeats.slice(0, -1).join(', ')} or ${RULES.killFeats[RULES.killFeats.length - 1]} suits destroyed over a career.`,
  awaken: 'Was on the field when a friendly ace was killed, and lived.', shield: 'Drew 1,500 or more damage away from the unit it was guarding in one battle.',
};
/** A pilot's deeds as tags: each one gave a free stat point every time it happened. */
const featTags = (p: Pilot) => Object.entries(p.feats ?? {}).map(([k, n]) => tagT(n > 1 ? `${FEATS[k]} ×${n}` : FEATS[k], `${FEATS[k]}\n${FEAT_TIP[k]}\nOne free stat point each time.`, 'y')).join(' ');
/** Enemy suits taken after won battles and not yet dealt with: sell them, keep them as spare parts, or let the lab copy a newer generation. Shown in the debrief and in the Store. */
function capturedPanel(c: Campaign): string {
  const keys = Object.keys(c.captured ?? {}).filter(k => c.captured![k] > 0).sort(), study = Object.entries(c.study ?? {}).filter(q => q[1] > 0);
  if (!keys.length && !study.length) return '';
  const row = (k: string) => {
    const { v, gen } = capKey(k), n = c.captured![k], block = studyBlock(c, k), had = c.study?.[k] ?? 0;
    return `<div class="lrow cap"><div><b>${n} × ${VARIANTS[v].name} Gen ${gen}</b><small>Sells for ${money(capValue(k))} each</small></div><div class="row">${btn('capsell', k, `Sell all — ${money(n * capValue(k))}`)}${btn('capspare', k, `Keep as spare parts — +${n}`, '', false, 'Each spare part refills one suit in any squad')}${gen >= 2 ? btn('caplab', k, `Give to the lab — ${Math.min(ECON.capStudy, had + n)} / ${ECON.capStudy}`, 'go', !!block, block || `After ${ECON.capStudy} of these, every ${VARIANTS[v].name} squad fields Gen ${gen} with no research to pay for`) : ''}</div></div>`;
  };
  return `<div class="pan"><div class="lbl">Captured suits</div><p class="small dim">Enemy squads still on the field when their mothership was destroyed. Decide what to do with each kind. Destroy every enemy suit instead and the mothership itself surrenders and is sold.</p>${keys.map(row).join('')}${study.map(([k, n]) => { const { v, gen } = capKey(k); return `<p class="small">The lab is studying ${VARIANTS[v].name} Gen ${gen}: ${n} / ${ECON.capStudy} suits.</p>`; }).join('')}</div>`;
}
/** One row of the debrief's army table: suits left as pips (or an ace's suit health as a bar), the level change, what was learned, kills. */
function unitRow(u: UnitLine): string {
  const fell = u.was - u.now, gone = fell - u.back, n = new Map<keyof Stats, number>(); for (const k of u.ups) n.set(k, (n.get(k) ?? 0) + 1);
  const ace = u.kind === 'ace', nm = (r: number) => (ace ? RANK_NAMES[r] : `Lv ${r}`), pct = Math.round((u.hp ?? 0) * 100), notes = [...u.notes];
  const lv = u.lv1 > u.lv0 ? `<span class="lv up">${nm(u.lv0)} ▲ ${ace ? nm(u.lv1) : u.lv1}</span>` : u.lv1 < u.lv0 ? `<span class="lv down">${nm(u.lv0)} ▼ ${u.lv1}</span>` : `<span class="lv">${nm(u.lv1)}</span>`;
  let state: string;
  if (ace) {
    state = u.out === 'kia' ? '<b class="bad">Killed in action</b>' : u.out === 'destroyed' ? '<b class="bad">Suit destroyed</b>' : `<span class="hpb${pct < 35 ? ' low' : ''}" role="img" aria-label="Suit health ${pct}%"><i style="width:${pct}%"></i></span><b>${pct}%</b>`;
    if (u.out === 'destroyed') notes.unshift('The pilot got out alive');
    if (u.hurt && u.out !== 'kia') notes.push('Injured: misses next mission');
  } else {
    const tip = ['Suits', `${u.now + u.back} of 5 ready for the next battle.`, ...(u.back ? [`${u.back} shot down, then recovered after the win.`] : []), ...(gone ? [`${gone} destroyed for good: replace them with Refill at the base.`] : []), ...(u.was < 5 ? [`${5 - u.was} places were already empty.`] : [])].join('\n');
    state = `<span class="pips" role="img" aria-label="${u.now} of 5 suits left, ${fell} lost, ${u.back} recovered"${tipAttr(tip)}>${[0, 1, 2, 3, 4].map(i => `<i class="${i < u.now ? 'on' : i < u.now + u.back ? 'back' : i < u.was ? 'lost' : ''}"></i>`).join('')}</span>${gone ? `<b class="bad">−${gone}</b>` : ''}${u.back ? `<b class="good">+${u.back}</b>` : ''}`;
    if (u.now === 0 && u.was > 0 && u.keep) notes.unshift('Wiped out. Your main character walked away, so their Road to Ace is kept');
    else if (u.now === 0 && u.was > 0) notes.unshift(u.back ? 'Wiped out in the fight. The recovered suits keep the squad going; its Road to Ace starts again' : 'Wiped out. The squad keeps its name: refill it at the base. Its Road to Ace starts again');
  }
  const chips = [...n].map(([k, c]) => `<em${tipAttr((ace ? STAT_TIP : SQ_TIP)[k])}>+${c} ${ace ? STAT_NAMES[k] : STAT_LABEL[k]}</em>`).join('') + (ace && u.xp ? `<em class="n">+${u.xp} XP</em>` : '');
  const quiet = !fell && u.lv1 === u.lv0 && !notes.length && !u.out && !ace, wiped = !ace && u.now === 0 && u.was > 0;
  return `<div class="ur${quiet ? ' quiet' : ''}${ace ? ' ace' : ''}${wiped ? ' wiped' : ''}"><span class="ur-n"><b>${esc(u.name)}</b><i>${esc(ace ? `${u.type} · Ace` : u.type)}</i>${wiped ? '<em class="st">Wiped out</em>' : ''}</span><span class="ur-p">${state}</span>${lv}<span class="chips">${chips}</span><span class="ur-k">${u.kills} kill${u.kills === 1 ? '' : 's'}</span>${notes.length ? `<span class="ur-x">${notes.map(esc).join(' · ')}</span>` : ''}</div>`;
}
function armyPanel(r: Report): string {
  const us = r.units ?? [], sq = us.filter(u => u.kind === 'sq'), was = sq.reduce((a, u) => a + u.was, 0), lost = sq.reduce((a, u) => a + u.was - u.now - u.back, 0);
  const back = sq.reduce((a, u) => a + u.back, 0), ups = us.filter(u => u.lv1 > u.lv0).length, kills = us.reduce((a, u) => a + u.kills, 0), notes = r.sections.find(q => q.h === 'Your army')?.lines ?? [];
  const tile = (v: string, l: string, cls = '') => `<div class="tile ${cls}"><b>${v}</b><span>${l}</span></div>`;
  return `<div class="pan"><div class="lbl">Your army</div>
    <div class="tiles">${tile(`${lost} / ${was}`, 'Suits destroyed', lost ? 'bad' : '')}${tile(String(back), 'Recovered after the win', back ? 'good' : '')}${tile(String(ups), 'Units levelled up', ups ? 'good' : '')}${tile(String(kills), 'Enemy suits shot down')}</div>
    ${notes.map(l => `<p class="small dim">${esc(l)}</p>`).join('')}
    <div class="urs">${us.map(unitRow).join('')}</div>
    <p class="key small dim"><span class="pips"><i class="on"></i></span> In service <span class="pips"><i class="back"></i></span> Recovered after the win <span class="pips"><i class="lost"></i></span> Destroyed: needs replacing <span class="pips"><i></i></span> Empty place</p></div>`;
}
function report(r: Report): string {
  const title = r.outcome === 'win' ? 'Mission complete' : r.outcome === 'lose' ? 'Mission failed' : r.outcome === 'retreat' ? 'Retreated' : 'Draw';
  const rows = (m: [string, number][]) => m.map(q => `<div class="sr"><span>${esc(q[0])}</span><b class="${q[1] < 0 ? 'bad' : 'good'}">${q[1] > 0 ? '+' : ''}${money(q[1])}</b></div>`).join('');
  const total = (k: string, v: number) => `<div class="sr total"><span>${k}</span><b class="${v < 0 ? 'bad' : ''}">${v > 0 ? '+' : ''}${money(v)}</b></div>`;
  const army = r.units?.length ? armyPanel(r) : '', rest = r.sections.filter(q => !(army && q.h === 'Your army'));
  return `<div class="page"><div class="hero-band"><div class="hb-top"><span class="kicker">Debrief</span></div><h1 class="${r.outcome === 'win' ? 'good' : r.outcome === 'lose' ? 'bad' : ''}">${title}</h1><p>${esc(r.title)} — ${esc(r.why)}.</p></div>
    <div class="duo wide"><div class="pan det">${r.money.length ? `<div class="lbl">Mission earned</div>${rows(r.money)}${total('Mission earned', r.earned)}` : ''}
      ${r.costs.length ? `<div class="lbl">This week's running costs</div><p class="small dim">Paid every week, whatever you do with it. Your faction pays the squads' own wages; commanders and Aces are yours to pay.</p>${rows(r.costs)}` : ''}${total("Week's result", r.net)}
      <div class="row">${btn('continue2', '', S.c ? 'Back to base' : 'Main menu', 'go')}</div></div>
    <div class="rep-r">${army}${S.c ? capturedPanel(S.c) : ''}<div class="cols">${rest.map(q => `<div><div class="lbl">${esc(q.h)}</div><ul class="small">${q.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul></div>`).join('')}</div></div></div></div>`;
}

/* ---------- battles ---------- */
function fight(c: Campaign, m: Mission) {
  const setup = buildSetup(c, m, S.sel), G = createBattle(setup), mine = FACTIONS[c.faction], foe = FACTIONS[1 - c.faction];
  S.screen = 'battle'; root.innerHTML = '';
  S.unmount = mountBattle(root, G, { title: m.name, objective: m.desc, colors: [mine, foe], factions: [c.faction, 1 - c.faction], arb: !!c.arb, canRetreat: true, onEnd: (res: BattleResult) => {
    S.unmount?.(); S.unmount = null;
    for (const u of G.U) { if (u.side !== 0) continue; const s = c.squads.find(q => q.id === u.ref), h = c.heroes.find(q => q.id === u.ref); if (s) { s.ai = u.ai; s.aggr = u.aggr; } if (h) { h.set.ai = u.ai; h.set.aggr = u.aggr; h.set.pursuit = u.pursuit; } }
    S.report = applyResult(c, m, res); maybeOfferMentor(c, fielded(), new RNG(c.seed ^ (c.week * 104729))); save(c); S.mission = null; S.screen = 'report'; render();
  } });
}
/** The best swarm battle so far, kept in the browser. */
const SWARMKEY = 'mechawar.swarm';
/** How many swarm suits open the core when `n` aces fly (same rule as the battle). */
const swarmOpen = (n: number) => Math.round(SWARM.openAt * Math.max(1, n / SWARM.aces) ** SWARM.openExp / 100) * 100;
type SwarmBest = { won: boolean; t: number; wave: number };
function swarmBest(): SwarmBest | null { try { const b = JSON.parse(localStorage.getItem(SWARMKEY) ?? 'null'); return b && typeof b.t === 'number' ? b : null; } catch { return null; } }
const fmtT = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function swarmFight() {
  const seed = (Math.random() * 2 ** 31) | 0, { setup, aces } = swarmSetup(fielded(), seed, loadMeta().up); if (!aces.length) return;
  const G = createBattle(setup);
  S.screen = 'battle'; root.innerHTML = '';
  S.unmount = mountBattle(root, G, { title: 'The Swarm', objective: `Destroy ${G.swarm!.openAt} swarm suits to open the core, then keep an ace there for ${SWARM.need} seconds.`, colors: [FACTIONS[0], { col: '#cbd5e1', dark: '#475569' }], canRetreat: true, onEnd: res => {
    S.unmount?.(); S.unmount = null; const sw = G.swarm!, won = res.outcome === 'win', prev = swarmBest();
    const better = !prev || (won && (!prev.won || G.t < prev.t)) || (!won && !prev.won && sw.wave > prev.wave);
    if (better) try { localStorage.setItem(SWARMKEY, JSON.stringify({ won, t: Math.round(G.t), wave: sw.wave })); } catch { /* not remembered */ }
    const fell = res.units.filter(u => u.side === 0 && u.type === 'hero' && u.destroyed).map(u => u.name), lost = res.units.filter(u => u.side === 0 && u.type === 'sq').reduce((n, u) => n + (5 - u.suits), 0);
    S.report = { title: 'The Swarm', outcome: res.outcome, why: res.why, costs: [], earned: 0, sections: [{ h: 'The battle', lines: [`Time: ${fmtT(G.t)}`, `Waves: ${sw.wave}`, `Swarm suits destroyed: ${sw.downed}`, sw.open ? 'The core was opened' : 'The core stayed sealed', `Squad suits lost: ${lost}`, fell.length ? `Aces shot down: ${fell.join(', ')}` : 'No ace was shot down', ...(sw.turned.length ? sw.turned.map(n => `${n} was assimilated`) : ['Nobody was assimilated']), ...sw.spent.map(n => `${n} self-destructed`), better ? 'A new best' : ''].filter(Boolean) }], money: [], net: 0 };
    S.screen = 'report'; render();
  } });
}
/** The legends beaten so far, kept in the browser. */
const LEGKEY = 'mechawar.legends', ARENA_MAX = 4;
function beaten(): Record<string, number> { try { const b = JSON.parse(localStorage.getItem(LEGKEY) ?? '{}'); return b && typeof b === 'object' ? b : {}; } catch { return {}; } }
function arenaFight() {
  if (!S.arL.length || S.arA.length !== S.arL.length) return;
  const seed = (Math.random() * 2 ** 31) | 0, { setup } = arenaSetup(fielded(), S.arL, S.arA, seed), G = createBattle(setup), ids = [...S.arL];
  S.screen = 'battle'; root.innerHTML = '';
  const bonds = bondsOf(ids);
  S.unmount = mountBattle(root, G, { title: "Legends' Arena", objective: `Shoot down ${ids.map(i => LEGEND_BY[i].name).join(', ')}.${bonds.length ? ` Bonds: ${bonds.map(b => b.name).join(', ')}.` : ''}`, colors: [FACTIONS[0], { col: '#fde047', dark: '#713f12' }], canRetreat: true, onEnd: res => {
    S.unmount?.(); S.unmount = null; const won = res.outcome === 'win', b = beaten();
    if (won) { for (const i of ids) b[i] = (b[i] ?? 0) + 1; try { localStorage.setItem(LEGKEY, JSON.stringify(b)); } catch { /* not remembered */ } }
    const legs = G.U.filter(u => u.leg), mine = G.U.filter(u => u.side === 0 && u.type === 'hero');
    S.report = { title: "Legends' Arena", outcome: res.outcome, why: res.why, costs: [], earned: 0, money: [], net: 0, sections: [
      { h: 'The legends', lines: legs.map(u => `${u.name}: ${u.dead || u.gone ? 'shot down' : `${Math.round((100 * u.hp) / u.max)}% left`} · ${G.msgs.filter(m => m.s === `${u.name}: ${u.leg!.call}`).length ? `${u.leg!.call} used` : 'no move used'}`) },
      { h: 'Your aces', lines: mine.map(u => `${u.name}: ${u.dead ? 'shot down (back home safe)' : `${Math.round((100 * u.hp) / u.max)}% left`} · ${Math.round(u.rec.total)} damage dealt`) },
      { h: 'The fight', lines: [`Time: ${fmtT(G.t)}`, ...(bonds.length ? [`Bonds: ${bonds.map(x => x.name).join(', ')}`] : []), won ? 'Marked as beaten on the list' : ''].filter(Boolean) }] };
    S.screen = 'report'; render();
  } });
}
/** The mothership as it looks in battle, a little larger with each hull Mk; the drawn figure if there is no picture. */
function shipPic(c: Campaign): string {
  const col = c.arb ? '#e2e8f0' : FACTIONS[c.faction].col, u = c.arb ? spriteUrl('ship-arb') : spriteUrl(`ship-f${c.faction}`, 'ship');
  return u ? `<img class="shippic" src="${u}" style="--suit:${col};width:${76 + 8 * (c.ship?.hull ?? 1)}%" alt="Mothership seen from above">` : shipFigure(c.ship ?? {}, col, !!c.arb);
}
function skirmish(three = false) {
  const seed = (Math.random() * 2 ** 31) | 0, c = newCampaign('Skirmish', 0, seed, true), r = new RNG(seed);
  const armyOf = (side: number): ArmyDef => ({ ship: true, squads: (['M', 'A', 'H', 'A', 'M', 'S', 'T', 'B'] as VarKey[]).map((v, i): SquadDef => ({ ref: `${side}-${i}`, name: VARIANTS[v].name, variant: v, suits: 5, rank: r.int(2), ai: side === 1, aggr: 1, elite: i === 3 ? { name: 'Cdr', co: 5 } : null })),
    heroes: [heroDef(side ? c.rivals[r.int(3)] : c.heroes[0])] });
  const objs: Objective[] = [{ k: 'quota', n: 12 }, { k: 'flagship', target: (1 + r.int(2)) as Side }, { k: 'pacify', n: 4 }, { k: 'clear' }], obj = objs[r.int(4)];
  const cut = (a: ArmyDef): ArmyDef => ({ ...a, squads: a.squads.slice(0, 6).map(q => ({ ...q, ai: true })), heroes: [] });
  const G = three
    ? createBattle({ seed, terrain: genTerrain(seed), type: 'skirmish', armies: [{ ship: true, squads: [], heroes: [c.heroes[0], c.rivals[0], c.rivals[1]].map(h => heroDef(h)) }, cut(armyOf(1))], third: cut(armyOf(1)), obj, fx: true })
    : createBattle({ seed, terrain: genTerrain(seed), type: 'skirmish', armies: [armyOf(0), armyOf(1)], fx: true });
  const goal = !three ? 'Destroy the enemy mothership, or break every enemy unit.' : obj.k === 'quota' ? `Destroy ${obj.n} enemy suits, from either army.` : obj.k === 'flagship' ? `Sink the ${obj.target === 2 ? 'second' : 'first'} enemy mothership.` : obj.k === 'pacify' ? `Disarm ${obj.n} enemy units: break their weapons or make them give up.` : 'Clear the field of both armies.';
  S.screen = 'battle'; root.innerHTML = '';
  S.unmount = mountBattle(root, G, { title: three ? 'Three-way battle' : 'Quick battle', objective: goal, colors: [FACTIONS[0], FACTIONS[1]], canRetreat: true, onEnd: res => {
    S.unmount?.(); S.unmount = null; const lost = (s: number) => res.units.filter(u => u.side === s && u.type === 'sq').reduce((n, u) => n + (5 - u.suits), 0);
    S.report = { title: 'Quick battle', outcome: res.outcome, why: res.why, costs: [], earned: 0, sections: [{ h: 'Losses', lines: [`You lost ${lost(0)} suits`, `The enemy lost ${lost(1)} suits`, ...res.duels.map(d => `Ace duel: ${res.units.find(u => u.ref === d.win)?.name} ${d.kind === 'destroyed' ? 'shot down' : 'drove off'} ${res.units.find(u => u.ref === d.lose)?.name}`)] }], money: [], net: 0 };
    S.screen = 'report'; render();
  } });
}

/* ---------- actions ---------- */
function act(a: string, v: string) {
  const c = S.c;
  for (const k of ['cname', 'lname', 'sours', 'sfoe', 'svil'] as const) { const el = document.getElementById(k) as HTMLInputElement | null; if (el) S[k] = el.value; } // typed names survive a redraw
  if (a === 'useupdate') return useUpdate();
  if (a === 'install') { void install(); return; }
  if (a === 'theme') flipTheme();
  else if (a === 'menusel') { S.menu = v; S.delSure = ''; S.showExport = false; }
  else if (a === 'lifesel') { S.lifeSel = S.lifeSel === v ? '' : v; S.hdel = ''; }
  else if (a === 'hshow') { S.hf.hidden = v === '1'; S.lifeSel = ''; S.hdel = ''; }
  else if (a === 'hhide') { const all = legacy(), l = all.find(x => x.id === v); if (l) { l.hidden = !l.hidden; saveLives(all); S.lifeSel = ''; toast(l.hidden ? `${l.name} is hidden` : `${l.name} is back`); } }
  else if (a === 'hdel') { if (S.hdel !== v) S.hdel = v; else { const all = legacy(), l = all.find(x => x.id === v); saveLives(all.filter(x => x.id !== v)); S.hdel = ''; S.lifeSel = ''; if (S.heir?.id === v) S.heir = null; if (l) toast('Deleted for good'); } }
  else if (a === 'tometa') { S.menu = 'meta'; S.screen = 'menu'; }
  else if (a === 'buymeta') { const m = loadMeta(), e = buyMeta(m, v); if (e) return toast(e); saveMeta(m); }
  else if (a === 'lang') toggleLang();
  else if (a === 'continue') { S.c = load(); if (S.c) { if (!S.c.board.length) genBoard(S.c); S.screen = S.c.lead?.end && !S.c.lead.end.seen ? 'ending' : 'base'; } }
  else if (a === 'faction') S.faction = +v as Side;
  else if (a === 'origin') S.origin = v as VarKey;
  else if (a === 'nature') S.nature = v as Nature;
  else if (a === 'htype') S.htype = +v;
  else if (a === 'talent') S.talent = v;
  else if (a === 'heir') S.heirOn = v === '1';
  else if (a === 'nextlife') { if (c) { settle(c); const l = lifeRecord(c); if (l) { keepLife(l); S.heir = l; S.heirOn = true; S.heirFor = ''; } if (c.lead?.end) c.lead.end.seen = true; save(c); } S.menu = 'new'; S.screen = 'menu'; }
  else if (a === 'reroll') S.talents = [];
  else if (a === 'easy' && S.screen === 'menu') S.easy = v === '1';
  else if (a === 'war') S.war = +v;
  else if (a === 'new') { const name = S.cname.trim(), seed = (Math.random() * 2 ** 31) | 0; const mt = loadMeta(), open = Math.min(WAR.max, mt.war ?? 0); const arb = (S.faction as number) === 2; S.c = newCampaign(name, arb ? 0 : S.faction, seed, false, mt.up, S.war < 0 || S.war > open ? open : S.war); S.c.easy = S.easy; { const st = storyOf(S.c); st.seen = [...(mt.seen ?? [])]; st.ours = S.sours.trim() || undefined; st.foe = S.sfoe.trim() || undefined; st.villain = S.svil.trim() || undefined; S.sours = S.sfoe = S.svil = ''; st.open = pickLine(S.c, 'premise.open', { premise: st.premise }, {}, new RNG(seed ^ 0x09e7))?.text; } if (arb) { const heir = S.heirOn ? S.heir : null; arbStart(S.c, S.lname.trim() || (heir ? S.heirName : pilotName(new RNG(seed ^ 0x5bd1))), S.nature, heir ? S.heirTalents : S.talent, heir ? heir.type ?? 0 : typesOpen().includes(S.htype) ? S.htype : 0, heir ? { name: heir.name, life: heir.life } : undefined, (cc, k) => gainTalent(cc, k, true)); } else { const heir = S.heirOn ? S.heir : null; if (heir) newLead(S.c, S.lname.trim() || S.heirName, S.origin, S.nature, S.talent, { name: heir.name, life: heir.life, suit: heir.suit }, heir.type ?? 0); else newLead(S.c, S.lname.trim() || pilotName(new RNG(seed ^ 0x5bd1)), S.origin, S.nature, S.talent, undefined, typesOpen().includes(S.htype) ? S.htype : 0); } S.talents = []; S.lname = ''; S.heirFor = ''; genBoard(S.c); save(S.c); S.tab = 'missions'; S.screen = 'base'; }
  else if (a === 'skirmish') { S.c = null; skirmish(); return; }
  else if (a === 'skirmish3') { S.c = null; skirmish(true); return; }
  else if (a === 'swarm') { S.c = null; swarmFight(); return; }
  else if (a === 'fuseopen') { S.fuseOpen = !S.fuseOpen; }
  else if (a === 'aro') { S.arOpen = S.arOpen === v ? '' : v; }
  else if (a === 'arl') { S.arL = S.arL.includes(v) ? S.arL.filter(x => x !== v) : S.arL.length < ARENA_MAX ? [...S.arL, v] : S.arL; S.arA = S.arA.slice(0, S.arL.length); }
  else if (a === 'ara') { S.arA = S.arA.includes(v) ? S.arA.filter(x => x !== v) : S.arA.length < S.arL.length ? [...S.arA, v] : S.arA; }
  else if (a === 'arena') { S.c = null; arenaFight(); return; }
  else if (a === 'showimport') S.showImport = true;
  else if (a === 'import') { const e = takeCode((document.getElementById('imp') as HTMLTextAreaElement).value); if (e) return toast(e); toast('Loaded'); }
  else if (a === 'showexport') S.showExport = true;
  else if (a === 'pickfile') { (document.getElementById('loadfile') as HTMLInputElement | null)?.click(); return; }
  else if (a === 'savefile') { const b = new Blob([transferCode()], { type: 'text/plain' }), u = URL.createObjectURL(b), l = document.createElement('a'); l.href = u; l.download = `mecha-war-save-${new Date().toISOString().slice(0, 10)}.txt`; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); return toast('Save file downloaded'); }
  else if (a === 'delcamp') { if (S.delSure !== 'camp') S.delSure = 'camp'; else { wipe(); S.c = null; S.delSure = ''; S.menu = ''; toast('Campaign deleted'); } }
  else if (a === 'delall') { if (S.delSure !== 'all') S.delSure = 'all'; else { for (const k of PROFILE_KEYS) try { localStorage.removeItem(k); } catch { /* nothing to remove */ } S.c = null; S.delSure = ''; S.menu = ''; S.heir = null; toast('Everything deleted'); } }
  else if (a === 'continue2') { S.report = null; S.screen = S.c ? 'base' : 'menu'; S.tab = 'missions'; if (S.c?.lead?.end && !S.c.lead.end.seen) S.screen = 'ending'; }
  else if (a === 'endok') { if (c?.lead?.end) { c.lead.end.seen = true; save(c); } S.screen = 'base'; S.tab = 'log'; S.lsel = 'life'; }
  else if (!c) return;
  else if (a === 'msel') S.msel = v;
  else if (a === 'rsel') S.rsel = v;
  else if (a === 'lsel') S.lsel = v;
  else if (a === 'usel') { S.usel = v; S.leadAsk = ''; }
  else if (a === 'leadask') S.leadAsk = v;
  else if (a === 'leadno') S.leadAsk = '';
  else if (a === 'fsel') S.fsel = v;
  else if (a === 'tosuit') { S.hsel = v; S.slot = ''; S.tab = 'hangar'; }
  else if (a === 'roster' && S.c) { if (S.c.heroes.some(h => h.id === v) && S.tab !== 'army') { S.hsel = v; S.slot = ''; S.tab = 'hangar'; } else { S.usel = v; S.leadAsk = ''; S.tab = 'army'; } }
  else if (a === 'order' && S.c) { S.c.order = v as Stance | 'mission'; save(S.c); }
  else if (a === 'toship') { S.tab = 'factory'; S.fsel = 'ship'; }
  else if (a === 'hsel') { S.hsel = v; S.slot = ''; }
  else if (a === 'slot') S.slot = S.slot === v ? '' : v;
  else if (a === 'setpart') { const [id, sl, val] = v.split('|'), hh = c.heroes.find(q => q.id === id); if (!hh) return; const e = setPart(c, hh, sl as Slot, val); if (e) return toast(e); S.slot = ''; save(c); }
  else if (a === 'tab') { S.tab = v; S.slot = ''; const pg = root.querySelector('.page'); if (pg) pg.scrollTop = 0; }
  else if (a === 'tomenu') { save(c); S.screen = 'menu'; }
  else if (a === 'abandon') { wipe(); S.c = null; S.screen = 'menu'; }
  else if (a === 'copy') { const t = (document.getElementById('exp') as HTMLTextAreaElement); t.select(); navigator.clipboard?.writeText(t.value).then(() => toast('Save code copied'), () => toast('Select the code and copy it by hand')); return; }
  else if (a === 'take') { const m = c.board.find(x => x.id === v); if (!m) return; S.mission = m; const aces = c.heroes.filter(heroReady).slice(0, c.hq).map(h => h.id); S.sel = { squads: c.squads.filter(s => s.suits > 0).slice(0, 20 - aces.length).map(s => s.id), heroes: aces }; S.screen = 'brief'; }
  else if (a === 'back') { S.mission = null; S.screen = 'base'; }
  else if (a === 'deploy') { if (S.mission) { fight(c, S.mission); return; } }
  else {
    const [id, arg] = v.split(':'), h = c.heroes.find(x => x.id === id), s = c.squads.find(x => x.id === v);
    let e = '';
    if (a === 'rolltraits' && h) e = rollTraits(c, h);
    else if (a === 'sellwp') { const n = c.inv['wp_' + v] ?? 0; if (n) { c.inv['wp_' + v] = 0; delete c.inv['wp_' + v]; c.funds += n * WRES.pay; (c.wres ??= {})[v] = (c.wres[v] ?? 0) + n; const mt = loadMeta(); (mt.wres ??= {})[v] = Math.max(mt.wres[v] ?? 0, c.wres[v]); saveMeta(mt); } }
    else if (a === 'refill' && s) e = refill(c, s);
    else if (a === 'refillall') { for (const q of c.squads) if (q.suits < 5) e = refill(c, q) || e; }
    else if (a === 'disband') e = disband(c, v);
    else if (a === 'sqai' && s) s.ai = !s.ai;
    else if (a === 'buysq') e = buySquad(c, v as VarKey);
    else if (a === 'shippart') e = buyShipPart(c, v as ShipKey);
    else if (a === 'buy') e = buyItem(c, v);
    else if (a === 'sell') sellItem(c, v);
    else if (a === 'capsell') e = sellCaptured(c, v);
    else if (a === 'capspare') e = spareCaptured(c, v);
    else if (a === 'caplab') e = studyCaptured(c, v);
    else if (a === 'hq') e = upgradeHQ(c);
    else if (a === 'research') e = startResearch(c, v as VarKey);
    else if (a === 'easy') c.easy = v === '1';
    else if (a === 'bp') e = buyBlueprint(c);
    else if (a === 'point' && h) e = spendPoint(h, arg as keyof Stats, c);
    else if (a === 'refit' && h) e = refit(c, h, arg as Lineage);
    else if (a === 'restyle' && h) e = restyle(c, h, arg as Lineage);
    else if (a === 'upgen' && h) e = upgradeGen(c, h);
    else if (a === 'retune' && h) e = retune(c, h);
    else if (a === 'lead' && h) { e = setLead(c, h, arg); S.leadAsk = ''; }
    else if (a === 'gen2' && h) e = upgradeGen2(c, h, arg as Lineage, false);
    else if (a === 'proto' && h) e = upgradeGen2(c, h, arg as Lineage, true);
    else if (a === 'gen3' && h) e = buildGen3(c, h, arg as Lineage);
    else if (a === 'promote') { const p = c.pending[+id]; if (p) e = promote(c, p, arg); }
    else if (a === 'picktalent') { const p = c.picks?.[+id]; if (p?.kind === 'talent' && p.keys.includes(arg)) { if (gainTalent(c, arg)) c.picks!.splice(+id, 1); else e = 'That talent cannot go any higher'; } }
    else if (a === 'teach') { const p = c.picks?.[+id], mate = p?.kind === 'teach' ? c.heroes.find(q => q.id === p.hero) : undefined; if (p && mate) { e = teach(c, mate, arg); if (!e) c.picks!.splice(+id, 1); } }
    else if (a === 'path') { const [idx, how] = v.split(':'); e = takePath(c, +idx, how as 'disable' | 'kill'); }
    else if (a === 'prisoner') { const [idx, how] = v.split(':'); e = prisoner(c, +idx, how as 'join' | 'free' | 'hand'); }
    else if (a === 'mentor') { const [idx, k, lv] = v.split(':'), p = c.picks?.[+idx]; if (p?.kind === 'mentor') { e = acceptMentor(c, p.lifeId, p.name, p.co, k, +lv); if (!e) c.picks!.splice(+idx, 1); } }
    else if (a === 'skippick') c.picks?.splice(+v, 1);
    save(c);
    if (e) return toast(e);
    const note = takeFitNote(); if (note) return toast(note);
  }
  render();
}
function change(el: HTMLSelectElement | HTMLInputElement) {
  if (el.id === 'loadfile') { const f = (el as HTMLInputElement).files?.[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { const e = takeCode(String(rd.result ?? '')); toast(e || 'Loaded'); render(); }; rd.readAsText(f); return; }
  if (el.dataset.hf) { (S.hf as Record<string, string | boolean>)[el.dataset.hf] = el.value; S.lifeSel = ''; render(); return; }
  const c = S.c, k = el.dataset.c, id = el.dataset.h!; if (!c || !k) return;
  const h = c.heroes.find(x => x.id === id);
  if (k === 'pick') { const on = (el as HTMLInputElement).checked, l = c.heroes.some(x => x.id === id) ? S.sel.heroes : S.sel.squads, i = l.indexOf(id); if (on && i < 0) { if (l === S.sel.heroes && l.length >= c.hq) { toast(`Headquarters level ${c.hq}: ${c.hq} ${c.hq > 1 ? 'aces' : 'ace'} per mission. Upgrade it in Factory & shop.`); return; } if (S.sel.squads.length + S.sel.heroes.length >= 20) { toast('20 cards at most'); return; } l.push(id); } else if (!on && i >= 0) l.splice(i, 1); }
  else if (!h) return;
  else if (k === 'part') { const e = setPart(c, h, el.dataset.slot as Slot, el.value); if (e) { toast(e); return; } }
  else if (k === 'heroai') h.set.ai = el.value === '1';
  else if (k === 'pursuit') h.set.pursuit = el.value as Pursuit;
  else if (k === 'heroaggr') h.set.aggr = +el.value;
  save(c); render();
}
/** Parts of a screen that scroll inside themselves (the detail panel beside a list, the list, the bridge columns). */
const SCROLLERS = '.duo>.det,.duo>.ulist,.b-left,.b-right,.mi-list';
let lastView = '';
function render() {
  hideTip();
  if (S.screen === 'battle') return;
  if (S.c) { settle(S.c); fixHands(S.c); announceFusions(S.c); if (!S.c.wres) { const mw = loadMeta().wres ?? {}; S.c.wres = { ...mw }; } }
  if (S.screen === 'menu' || !S.c) prepHeir();
  setNames([...SECTORS, ...LEGENDS.map(l => l.name), ...legacy().flatMap(l => [l.name, ...(l.aces ?? []).map(a => a.name)]), S.heirName, S.heir?.name ?? '', S.screen === 'menu' || !S.c ? load()?.name ?? '' : '', ...(!S.c ? [] : [...S.c.heroes.map(h => h.pilot.name), ...S.c.rivals.map(h => h.pilot.name), ...S.c.squads.flatMap(q => [q.name, q.elite?.name ?? '']), ...S.c.memorial, ...S.c.pending.map(p => p.name), S.c.lead?.name ?? '', S.c.lead?.heirOf ?? '', S.c.name, S.c.story?.ours ?? '', S.c.story?.foe ?? '', S.c.story?.villain ?? '', ...Object.values(S.c.lead?.bonds ?? {}).map(b => b.name), ...(S.c.picks ?? []).map(p => (p as { name?: string }).name ?? '')])]);
  const y = root.querySelector('.page')?.scrollTop ?? 0, view = [S.screen, S.tab, S.menu, S.fsel, S.lsel].join('|');
  const inner = view === lastView ? [...root.querySelectorAll<HTMLElement>(SCROLLERS)].map(e => e.scrollTop) : []; // panels that scroll on their own keep their place when the same screen is redrawn
  lastView = view;
  root.innerHTML = (S.screen === 'menu' ? menu() : S.screen === 'ending' && S.c?.lead ? ending(S.c) : S.screen === 'report' && S.report ? report(S.report) : S.screen === 'brief' && S.c && S.mission ? brief(S.c, S.mission) : S.c ? base(S.c) : menu()) + (S.toast ? `<div class="toast">${esc(S.toast)}</div>` : '');
  const p = root.querySelector('.page'); if (p) p.scrollTop = y;
  if (inner.length) root.querySelectorAll<HTMLElement>(SCROLLERS).forEach((e, i) => { if (inner[i]) e.scrollTop = inner[i]; });
  floorText(root);
  const tab = root.querySelector('.tabs.t-top .on') as HTMLElement | null, bar = tab?.parentElement; // keep the current tab in view on a narrow screen
  if (tab && bar && (tab.offsetLeft < bar.scrollLeft || tab.offsetLeft + tab.offsetWidth > bar.scrollLeft + bar.clientWidth)) bar.scrollLeft = tab.offsetLeft - 12;
}
root.addEventListener('click', e => { if (S.screen === 'battle') return; const el = (e.target as HTMLElement).closest('[data-a]') as HTMLElement | null; if (el && !(el as HTMLButtonElement).disabled) act(el.dataset.a!, el.dataset.v ?? ''); });
root.addEventListener('change', e => { if (S.screen === 'battle') return; change(e.target as HTMLSelectElement); });
render();
// not while the new-campaign form is open: a redraw would lose what is being typed
void startOffline(() => { if (S.screen === 'menu' && !document.getElementById('cname')) render(); }, () => { if (S.screen !== 'battle' && !document.getElementById('cname')) toast('A new version is ready. It starts the next time you open the game.'); });
