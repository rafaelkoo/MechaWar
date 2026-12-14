// App shell: menu, base (missions, army, hangar, factory, rivals, log), briefing, battle, report.
import './ui/style.css';
import { BACKPACKS, ECON, FACTIONS, GEN, LINEAGES, PARTS, WEAPONS, WEAPON_TIER, METHOD_NAMES, RANK_NAMES, RANK_XP, RNG, SQUAD_RANK_NAMES, SQUAD_RANK_XP, STAT_KEYS, STAT_NAMES, TRAITS, TRIUMPH_STEP, VARIANTS, VAR_KEYS } from './core/config';
import type { ArmyDef, BattleResult, Campaign, Hero, Lineage, Method, Mission, Pursuit, Side, SquadDef, Stats, VarKey } from './core/types';
import { NEW_SUIT_COST, REFIT_COST, RETUNE_COST, Slot, buildGen3, buyBlueprint, buyItem, buySquad, disband, flagships, gen2Ready, hqCost, partOptions, promote, refill, refillCost, refit, retune, sellItem, setPart, spendPoint, startResearch, upgradeGen2, upgradeHQ } from './campaign/actions';
import { Selection, TYPE_NAMES, buildSetup, genBoard } from './campaign/missions';
import { Report, applyResult, endWeek, lineageOf, weeklyCost } from './campaign/postbattle';
import { heroDef, heroReady, itemName, itemPrice, load, newCampaign, parse, save, suitSpec, wipe } from './campaign/state';
import { createBattle } from './sim/battle';
import { genTerrain } from './sim/terrain';
import { mountBattle } from './ui/battle';
import { esc, money } from './ui/dom';
import { squadStats } from './core/levels';

import { SLOT_ICON, fieldPreview, missionSpot, suitFigure, theatre } from './ui/screens';
import { sprite } from './ui/sprites';
const root = document.getElementById('app')!;
/* Light / dark: follows the system until the player picks one; the choice is remembered in this browser. */
const themeNow = () => document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
try { const t = localStorage.getItem('mechawar.theme'); if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; } catch { /* no storage: follow the system */ }
function flipTheme() { const t = themeNow() === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('mechawar.theme', t); } catch { /* not remembered */ } }
const themeBtn = () => `<button data-a="theme" data-v="" title="Switch between light and dark">${themeNow() === 'dark' ? 'Light' : 'Dark'}</button>`;
type Screen = 'menu' | 'base' | 'brief' | 'battle' | 'report';
const S = { c: null as Campaign | null, screen: 'menu' as Screen, tab: 'missions', mission: null as Mission | null, sel: { squads: [], heroes: [] } as Selection, report: null as Report | null,
  toast: '', unmount: null as null | (() => void), faction: 0 as Side, showImport: false, easy: false, msel: '', hsel: '', slot: '' };
const TABS: [string, string][] = [['missions', 'Missions'], ['army', 'Army'], ['hangar', 'Hangar'], ['factory', 'Factory & shop'], ['rivals', 'Rivals'], ['log', 'Log']];
const tag = (s: string, cls = '') => `<span class="tag ${cls}">${esc(s)}</span>`;
const btn = (a: string, v: string, label: string, cls = '', dis = false, title = '') => `<button data-a="${a}" data-v="${esc(v)}" class="${cls}" ${dis ? 'disabled' : ''} ${title ? `title="${esc(title)}"` : ''}>${label}</button>`;
const meter = (v: number, max: number) => `<div class="meter ${v > max ? 'over' : ''}"><i style="width:${Math.min(100, (v / max) * 100)}%"></i></div>`;
const rankName = (h: Hero) => (h.pilot.rank === 4 && h.pilot.path === 'elite' ? 'Elite' : RANK_NAMES[h.pilot.rank]);
function toast(s: string) { if (!s) return; S.toast = s; render(); setTimeout(() => { if (S.toast === s) { S.toast = ''; render(); } }, 3200); }

/* ---------- menu ---------- */
function menu(): string {
  const sv = load();
  return `<div class="page"><div class="hero-band"><div class="hb-top"><span class="kicker">Mercenary command</span>${themeBtn()}</div><h1>Mecha War</h1><p class="dim">Lead a mercenary army of mobile suits. Take contracts, fight battles the Total War way, and turn green pilots into aces with suits built around how they fight.</p></div>
  <div class="grid">
    ${sv ? `<div class="pan"><h2>Continue</h2><p>${esc(sv.name)} — ${FACTIONS[sv.faction].n}<br>Week ${sv.week}, funds ${money(sv.funds)}</p>${btn('continue', '', 'Continue campaign', 'go')}</div>` : ''}
    <div class="pan"><h2>New campaign</h2><p><input id="cname" maxlength="30" placeholder="Commander name" value="Commander" style="width:100%"></p>
      <div class="row">${FACTIONS.map((f, i) => btn('faction', String(i), `<i class="sw" style="background:${f.col}"></i> ${f.n}`, S.faction === i ? 'on' : '')).join('')}</div>
      <p class="small dim">Both armies use the same suits for now. Your lead ace: ${FACTIONS[S.faction].lead}.</p>
      <div class="row"><span class="small dim">Difficulty</span>${btn('easy', '0', 'Normal', S.easy ? '' : 'on')}${btn('easy', '1', 'Easier', S.easy ? 'on' : '', false, 'A quarter fewer enemy squads in every mission')}</div><p class="small dim">Easier means a quarter fewer enemy squads.</p><div class="row">${btn('new', '', 'Start', 'go')}</div>${sv ? '<p class="small dim">Starting a new campaign replaces the saved one.</p>' : ''}</div>
    <div class="pan"><h2>Quick battle</h2><p>One even fight, 8 squads and an ace on each side, outside the campaign. Good for trying the controls.</p>${btn('skirmish', '', 'Fight')}</div>
    <div class="pan"><h2>Move a save</h2><p class="small dim">Saves live in this browser. To move one, copy the save code from the Log tab and paste it here.</p>
      ${S.showImport ? `<textarea id="imp" placeholder="Paste a save code"></textarea>${btn('import', '', 'Load this save')}` : btn('showimport', '', 'Paste a save code')}</div>
  </div></div>`;
}

/* ---------- base ---------- */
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
    const sq = c.squads.find(s => s.id === p.squadId), orphans = c.heroes.filter(x => x.pilot.rank < 4);
    h += `<div class="pan note"><h2>Promotion: ${esc(p.name)}</h2><p>${esc(p.name)} of ${esc(sq?.name ?? '?')} squad has fought well enough to become ${p.path === 'ace' ? 'an Ace' : 'an Elite'}. Their style suits a <b>${LINEAGES[p.lineage].n}</b> frame.</p><div class="row">
      ${btn('promote', `${i}:new`, `New custom suit — ${money(NEW_SUIT_COST)}`, '', c.heroes.length >= c.hq, c.heroes.length >= c.hq ? `Headquarters level ${c.hq} supports ${c.hq} custom suits. Upgrade it in Factory & shop.` : '')}
      ${orphans.map(o => btn('promote', `${i}:${o.id}`, `Take over ${esc(o.pilot.name)}'s suit`)).join('')}
      ${btn('promote', `${i}:elite`, 'Make squad commander', '', !!sq?.elite, sq?.elite ? 'This squad already has a commander' : 'Commander squads steady nearby units')}${btn('promote', `${i}:stay`, 'Not now')}</div></div>`;
  }
  if (short.length) h += `<div class="pan note"><b>${short.length} squad${short.length > 1 ? 's are' : ' is'} under strength.</b> ${c.inv.spare ? `${c.inv.spare} spare suit parts in store. ` : ''}${btn('refillall', '', `Refill all — up to ${money(cost)}`)}${c.funds < cost ? ` <span class="small dim">Replacement suits can be bought on credit, down to ${money(ECON.debtFloor)}.</span>` : ''}</div>`;
  if (c.won) h += `<div class="pan note"><b>The war is won.</b> You can keep taking contracts for as long as you like.</div>`;
  const cur = c.board.find(m => m.id === S.msel) ?? c.board[0], spots = new Map(c.board.map(m => [m.id, missionSpot(c.seed, m.seed)]));
  const kv = (k: string, v: string, cls = '') => `<div class="sr"><span>${k}</span><b class="${cls}">${v}</b></div>`;
  h += `<div class="scr-title">Missions<small>One mission per week. Wages and upkeep this week: ${money(w.wages + w.upkeep)}.</small></div><div class="mi"><div class="mi-map">
    ${theatre(c.seed, c.board.map((m, i) => ({ id: m.id, x: spots.get(m.id)!.x, y: spots.get(m.id)!.y, label: String(i + 1).padStart(2, '0'), sel: m === cur })))}
    <div class="mi-list">${c.board.map((m, i) => `<button class="mrow ${m === cur ? 'sel' : ''}" data-a="msel" data-v="${m.id}"><i>${String(i + 1).padStart(2, '0')}</i><span>${esc(m.name)}</span><em>${m.diff ? '★'.repeat(m.diff) : 'Low risk'}</em></button>`).join('')}</div>
    <div class="mi-foot">${btn('rest', '', 'Rest this week', '', false, 'Pay wages, take no mission')}</div></div>`;
  if (cur) {
    const sp = spots.get(cur.id)!;
    h += `<div class="pan mi-det"><div class="lbl">Mission ${String(c.board.indexOf(cur) + 1).padStart(2, '0')}</div><h2>${esc(cur.name)}</h2>
      <div>${tag(TYPE_NAMES[cur.type], cur.type === 'story' ? 'y' : cur.type === 'hunt' ? 'r' : '')}${cur.diff ? tag('Difficulty ' + '★'.repeat(cur.diff), cur.diff >= 4 ? 'r' : '') : tag('Low risk', 'g')}</div>
      ${fieldPreview(genTerrain(cur.seed, cur.type === 'scrap'))}
      <div class="lbl">Location</div>${kv('Sector', sp.sector)}${kv('Ground', cur.type === 'scrap' ? 'Junkyard' : 'Open field')}
      <div class="lbl">Objective</div><p class="small">${esc(cur.desc)}</p>
      <div class="lbl">Opposition</div><p class="small dim">${intel(c, cur)}</p>
      <div class="lbl">Pay</div>${kv('On completion', cur.pay ? money(cur.pay) : 'Salvage only', 'good')}
      <div class="row">${btn('take', cur.id, 'Take mission', 'go')}</div></div>`;
  }
  return h + '</div>';
}
function army(c: Campaign): string {
  let h = `<p class="small dim">Every unit levels up from what it does in battle. Shooting grows from ranged damage, Melee from close combat, Toughness from taking hits, Reaction from fire avoided. Units can level up in the middle of a fight, and so can the enemy's.</p><h2>Aces and custom suits (${c.heroes.length}/${c.hq})</h2><div class="grid">`;
  for (const x of c.heroes) {
    const p = x.pilot, nx = p.rank < 5 ? RANK_XP[p.rank + 1] : 0, cap = p.rank >= 5 ? 12 : 10;
    h += `<div class="pan"><h2><i class="sw" style="background:${x.suit.col}"></i> ${esc(p.name)}</h2><div>${tag(rankName(x), 'y')}${p.injured ? tag('Injured: misses next mission', 'r') : ''}${x.suit.repair ? tag('Suit being rebuilt', 'r') : ''}${p.traits.map(t => `<span class="tag g" title="${esc(TRAITS[t])}">${esc(t)}</span>`).join('')}</div>
      <p class="small dim">${nx ? `XP ${Math.floor(p.xp)} / ${nx}` : `XP ${Math.floor(p.xp)}`} · ${p.kills} kills · wage ${money(ECON.heroWage[p.rank])}/week</p>${nx ? meter(p.xp - RANK_XP[p.rank], nx - RANK_XP[p.rank]) : ''}
      <div class="stats">${STAT_KEYS.map(k => `<div><span>${STAT_NAMES[k]}</span><span><b>${Math.floor(p.stats[k])}</b> ${p.points > 0 && p.stats[k] < cap ? `<button data-a="point" data-v="${x.id}:${k}">+</button>` : ''}</span></div>`).join('')}</div>
      ${p.points > 0 ? `<p class="acc small">${p.points} free stat point${p.points > 1 ? 's' : ''} to place</p>` : '<p class="small dim">Most stat points come from how this pilot fights: damage dealt by weapon type, hits taken, shots dodged, flanking. One free point per promotion.</p>'}
      ${p.scars.length ? `<p class="small">Scars: ${p.scars.map(s => tag(s.k === 'adapted' ? `Adapted vs ${METHOD_NAMES[s.method!]}` : s.k === 'augmented' ? 'Augmented' : `${s.k === 'grudge' ? 'Grudge:' : 'Fears'} ${s.vsName}`, s.k === 'fear' ? 'r' : '')).join('')}</p>` : ''}
      ${Object.keys(p.triumphs).length ? `<p class="small">Triumphs: ${(Object.keys(p.triumphs) as Method[]).map(m => tag(`${TRIUMPH_STEP[p.triumphs[m]!]} ${METHOD_NAMES[m]}`, 'y')).join('')}</p>` : ''}
      <div class="row small"><label>Control <select data-c="heroai" data-h="${x.id}"><option value="0" ${x.set.ai ? '' : 'selected'}>You</option><option value="1" ${x.set.ai ? 'selected' : ''}>AI</option></select></label>
        <label>Pursuit <select data-c="pursuit" data-h="${x.id}">${(['ask', 'judge', 'always', 'never'] as Pursuit[]).map(v => `<option value="${v}" ${x.set.pursuit === v ? 'selected' : ''}>${{ ask: 'Ask me', judge: 'AI decides', always: 'Always chase', never: 'Never chase' }[v]}</option>`).join('')}</select></label>
        <label>Style <select data-c="heroaggr" data-h="${x.id}">${['Careful', 'Normal', 'Reckless'].map((n, i) => `<option value="${i}" ${x.set.aggr === i ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div></div>`;
  }
  h += `</div><h2 style="margin-top:18px">Squads (${c.squads.length}/${ECON.maxSquads})</h2><div class="scroll"><table><tr><th>Squad</th><th>Type</th><th>Suits</th><th>Experience</th><th>Skills (learned by how they fight)</th><th class="n">Wage</th><th>Control</th><th></th></tr>`;
  for (const s of c.squads) {
    const nx = SQUAD_RANK_XP[s.rank];
    h += `<tr><td><b>${esc(s.name)}</b>${s.elite ? ` <span class="small acc">★ Cdr ${esc(s.elite.name)}</span>` : ''}</td><td>${VARIANTS[s.variant].name}${c.gens[s.variant] > 1 ? ` <span class="small acc">Gen ${c.gens[s.variant]}</span>` : ''}</td><td class="${s.suits < 5 ? 'bad' : ''}">${s.suits}/5</td>
      <td>${SQUAD_RANK_NAMES[s.rank]} ${'›'.repeat(s.rank)} <span class="small dim">· ${s.xp}${nx ? ' / ' + nx : ''} XP · ${s.kills} kills</span></td><td class="small">${(() => { const t = squadStats(s.gains), f = (k: 'sh' | 'me' | 're' | 'en', n: string) => `<span class="${t[k] > 3 ? 'acc' : 'dim'}">${n} ${t[k]}</span>`; return `${f('sh', 'Shooting')} · ${f('me', 'Melee')} · ${f('re', 'Reaction')} · ${f('en', 'Toughness')}`; })()}</td><td class="n">${money(Math.round((ECON.squadWage[s.rank] * s.suits) / 5) + (s.elite ? ECON.eliteWage : 0))}</td>
      <td>${btn('sqai', s.id, s.ai ? 'AI' : 'You', s.ai ? '' : 'on')}</td><td>${s.suits < 5 ? btn('refill', s.id, `Refill ${money(refillCost(s, c.gens[s.variant]))}`) : ''} ${btn('disband', s.id, 'Disband', 'warn')}</td></tr>`;
  }
  return h + '</table></div>';
}
function hangar(c: Campaign): string {
  const x = c.heroes.find(q => q.id === S.hsel) ?? c.heroes[0];
  if (!x) return '<p class="dim">No custom suits yet. A squad pilot who earns a promotion can be given one.</p>';
  const p = x.pilot, su = x.suit, f = LINEAGES[su.lineage], sp = suitSpec(p, su), want = lineageOf(p.profile);
  const info = (s: Slot, v: string): { n: string; wt: number; en: number; x: string } => {
    if (s === 'w1' || s === 'w2') { if (!v) return { n: 'None', wt: 0, en: 0, x: '' }; const [id, t] = v.split(':'), d = WEAPONS[id]; return { n: d.n + (+t > 1 ? ' Mk ' + 'I'.repeat(+t) : ''), wt: d.wt, en: d.en, x: `DMG ${Math.round(d.dmg * WEAPON_TIER[+t]!.dmg)} · RNG ${d.rng}` }; }
    if (s === 'bp') { if (!v) return { n: 'None', wt: 0, en: 0, x: '' }; const d = BACKPACKS[v]; return { n: d.n, wt: d.wt, en: d.en, x: d.d }; }
    const t = +v, nm = { head: 'Sensor head', gen: 'Generator', legs: 'Thruster legs' }[s] + ' Mk ' + 'I'.repeat(t);
    if (s === 'head') { const d = PARTS.head[t]!; return { n: nm, wt: d.wt, en: d.en, x: `Aim +${d.acc} · Sight +${d.sight}` }; }
    if (s === 'gen') { const d = PARTS.gen[t]!; return { n: nm, wt: d.wt, en: 0, x: `Output ${d.budget} · Armour +${d.arm}` }; }
    const d = PARTS.legs[t]!; return { n: nm, wt: d.wt, en: d.en, x: `Mobility +${d.mob} · Speed ×${d.spd}` };
  };
  const now = (s: Slot) => (s === 'w1' ? `${su.parts.w1}:${su.parts.w1t}` : s === 'w2' ? (su.parts.w2 ? `${su.parts.w2}:${su.parts.w2t}` : '') : s === 'bp' ? su.parts.bp || '' : String(su.parts[s]));
  const pills = (i: { wt: number; en: number }) => `<span class="pills">${i.wt ? `<i>WT ${i.wt}</i>` : ''}${i.en ? `<i>EN ${i.en}</i>` : ''}</span>`;
  const slot = (s: Slot, label: string) => {
    const i = info(s, now(s)), open = S.slot === s;
    let r = `<button class="slot ${open ? 'sel' : ''}" data-a="slot" data-v="${s}" aria-expanded="${open}" title="${label}: change part"><span class="ico">${SLOT_ICON[s]}</span><span class="nm">${esc(i.n)}</span>${pills(i)}</button>`;
    if (open) r += `<div class="opts">${partOptions(c, x, s).map(o => { const q = info(s, o.v), on = o.v === now(s); return `<button class="opt ${on ? 'cur' : ''}" data-a="setpart" data-v="${x.id}|${s}|${o.v}"><span>${esc(o.label)}${on ? ' — fitted' : ''}${q.x ? `<small>${esc(q.x)}</small>` : ''}</span>${pills(q)}</button>`; }).join('')}</div>`;
    return r;
  };
  const sr = (k: string, v: string | number, cls = '') => `<div class="sr"><span>${k}</span><b class="${cls}">${v}</b></div>`;
  const gbar = (k: string, v: number, max: number) => `<div class="gb ${v > max ? 'over' : ''}"><div><span>${k}</span><b>${v} / ${max}</b></div>${meter(v, max)}</div>`;
  const pic = sprite(`portrait-${su.lineage}-g${su.gen}`, `portrait-${su.lineage}`, 'portrait');
  let work = '';
  if (su.tunedFor !== p.id) work += btn('retune', x.id, `Retune — ${money(RETUNE_COST)}`, '', false, 'Tuned for another pilot: −2 attack, −2 defence');
  if (su.gen < 3 && want !== su.lineage && want !== 'general') work += btn('refit', `${x.id}:${want}`, `Refit to ${LINEAGES[want].n} frame — ${money(REFIT_COST)}`, '', false, `${p.name} has been fighting like a ${LINEAGES[want].n} pilot`);
  if (gen2Ready(x)) { const l = want === 'general' ? su.lineage : want; work += btn('gen2', `${x.id}:${l}`, `Upgrade to ${LINEAGES[l].n} Gen 2 — ${money(ECON.gen2)}`, 'go'); }
  if (su.gen === 1) for (const k of Object.keys(c.inv).filter(k => k.startsWith('proto_'))) work += btn('proto', `${x.id}:${k.slice(6)}`, `Fit prototype: ${LINEAGES[k.slice(6) as Lineage].n} Gen 2`, 'go');
  if (su.gen < 3 && !su.pending) for (const l of c.blueprints) work += btn('gen3', `${x.id}:${l}`, `Build flagship: ${LINEAGES[l].n} Gen 3 — ${money(ECON.gen3)}, ${ECON.gen3Weeks} weeks`, 'go', flagships(c) >= ECON.maxFlagships, flagships(c) >= ECON.maxFlagships ? `An army can keep ${ECON.maxFlagships} flagship suits` : `Needs Piloting ${LINEAGES[l].req + GEN[3].req}`);
  return `<div class="scr-title">Suit settings<small>${S.slot ? 'Pick a part to fit.' : 'Pick a slot to change its part.'}</small></div>
    ${c.heroes.length > 1 ? `<div class="row ms-pilots">${c.heroes.map(q => btn('hsel', q.id, `<i class="sw" style="background:${q.suit.col}"></i>${esc(q.pilot.name)}`, q === x ? 'on' : '')).join('')}</div>` : ''}
    <div class="ms"><div class="ms-left"><div class="lbl">Weapon</div>${slot('w1', 'Main weapon')}${slot('w2', 'Second weapon')}<div class="lbl">Frame parts</div>${slot('head', 'Head')}${slot('gen', 'Generator')}${slot('legs', 'Legs')}<div class="lbl">Backpack</div>${slot('bp', 'Backpack')}
      <p class="small dim">Mk I parts are free to swap. Better parts come from the shop, salvage and scrap runs.</p></div>
    <div class="ms-mid"><div class="plate"><b>${esc(p.name)}</b><div>${tag(`${f.n} frame`)}${tag(`Gen ${su.gen}`, su.gen >= 3 ? 'y' : '')}</div></div>
      <div class="stage">${pic ? `<img class="fig" src="${pic.src}" alt="${esc(f.n)} suit">` : suitFigure(su.col, S.slot, su.lineage, su.gen, { w2: !!su.parts.w2, bp: !!su.parts.bp })}<div class="plat"></div></div>
      ${su.repair ? `<p class="bad small">Being rebuilt. Ready in ${su.repair} week${su.repair > 1 ? 's' : ''}.</p>` : ''}${su.pending ? `<p class="acc small">On order: ${LINEAGES[su.pending.lineage].n} Gen ${su.pending.gen}, ${su.pending.weeks} week${su.pending.weeks > 1 ? 's' : ''} to go.</p>` : ''}</div>
    <div class="ms-right"><div class="lbl">Frame</div>${sr('Hit points', sp.hp)}${sr('Armour', sp.arm)}${sr('Mobility', sp.mob)}${sr('Speed walk / boost', `${Math.round(sp.walk)} / ${Math.round(sp.boost)}`)}${sr('Sight', sp.sight)}
      <div class="lbl">Combat</div>${sr('Attack', (sp.attMod >= 0 ? '+' : '') + sp.attMod)}${sr('Defence score', Math.floor(p.stats.re) + sp.mob + sp.defMod)}${sr('Ability', sp.ability && sp.abLvl ? f.abName + (sp.abLvl > 1 ? ' II' : '') : f.ability ? `${f.abName} at Gen 2` : 'None', sp.abLvl ? 'good' : 'dim')}
      <div class="lbl">Pilot fit</div>${sr(`Piloting needed / ${esc(p.name.split(' ')[0])} has`, `${sp.req} / ${Math.floor(p.stats.pi)}`, sp.deficit ? 'bad' : '')}${sp.deficit ? `<p class="bad small">Too much suit for this pilot: mobility −${sp.deficit}, speed −${sp.deficit * 7}%.</p>` : ''}${su.tunedFor !== p.id ? '<p class="bad small">Tuned for another pilot: −2 attack, −2 defence.</p>' : ''}
      <div class="lbl">Load</div>${gbar('Weight', sp.weight, sp.wl)}${gbar('Generator output', sp.energy, sp.budget)}
      <div class="lbl">Workshop</div>${work ? `<div class="row">${work}</div>` : ''}${su.gen === 1 && !gen2Ready(x) ? `<p class="small dim">Gen 2 needs a Legend pilot or 3 triumphs (${p.triumphCount}/3).</p>` : work ? '' : '<p class="small dim">Nothing to build for this suit right now.</p>'}</div></div>`;
}
function factory(c: Campaign): string {
  let h = `<h2>Mass-produced squads</h2><div class="grid">`;
  const blurb: Record<VarKey, string> = { A: 'Machine guns and knives. The all-rounder.', M: 'Heat axes and shields. Closes in and hunts snipers and artillery.', H: 'Gatlings and thick armour. Holds the front.', S: 'Long rifles. Fragile, deadly to heavies, must stand still to fire.', B: 'Indirect cannon fire. Breaks groups and wears down aces.', T: 'Repairs nearby suits and restores ace Focus.' };
  for (const v of VAR_KEYS) h += `<div class="pan"><h2>${VARIANTS[v].name} squad</h2><p class="small">${blurb[v]}</p>${btn('buysq', v, `Build — ${money(VARIANTS[v].price)}`, '', c.squads.length >= ECON.maxSquads, c.squads.length >= ECON.maxSquads ? 'Your army is at its squad limit' : '')}</div>`;
  h += `</div><h2 style="margin-top:18px">Research: mass-produced generations</h2><p class="small dim">A new generation upgrades every squad of that type at once (Gen 2: HP +20%, armour +1, damage +10%. Gen 3: HP +40%, armour +2, damage +20%, pilot skill +1). Replacement suits cost ${ECON.genRefill * 100}% more per generation. One project at a time.${c.research ? ` <b class="acc">In the labs: ${VARIANTS[c.research.variant].name} Gen ${c.research.gen}, ${c.research.weeks} week${c.research.weeks > 1 ? 's' : ''} to go.</b>` : ''}</p><div class="scroll"><table>${VAR_KEYS.map(v => { const g = c.gens[v], n = g + 1; return `<tr><td>${VARIANTS[v].name}</td><td>Gen ${g}</td><td>${n > 3 ? '<span class="dim">Top generation</span>' : btn('research', v, `Research Gen ${n} — ${money(ECON.researchCost[n])}, ${ECON.researchWeeks[n]} weeks`, '', !!c.research, c.research ? 'The labs are busy' : '')}</td></tr>`; }).join('')}</table></div><h2 style="margin-top:18px">Headquarters</h2><div class="pan">Level ${c.hq}: supports ${c.hq} custom suits. ${c.hq < ECON.hqMax ? btn('hq', '', `Upgrade — ${money(hqCost(c))}`) : 'Top level.'}</div>
    <h2 style="margin-top:18px">Parts shop — this week's stock</h2><div class="scroll"><table>${c.shop.map(s => `<tr><td>${esc(itemName(s.id))}</td><td class="n">${money(itemPrice(s.id))}</td><td>${btn('buy', s.id, 'Buy')}</td></tr>`).join('') || '<tr><td class="dim">Sold out until next week.</td></tr>'}</table></div>`;
  h += `<h2 style="margin-top:18px">Flagship blueprints</h2><div class="pan">${c.blueprints.length ? `Owned: ${c.blueprints.map(l => tag(LINEAGES[l].n + ' Gen 3', 'y')).join('')}<br>` : ''}
    ${c.bpOffer ? `On offer: <b>${LINEAGES[c.bpOffer].n} Gen 3 blueprint</b> — ${money(ECON.blueprint)}. Once owned, the factory can build that flagship for an ace (Hangar). ${btn('bp', '', 'Buy blueprint')}` : c.week < 6 ? '<span class="dim">No one is selling flagship blueprints yet. Check back from week 6.</span>' : '<span class="dim">Nothing on offer.</span>'}</div>`;
  const inv = Object.keys(c.inv);
  h += `<h2 style="margin-top:18px">Store</h2><div class="scroll"><table>${inv.map(k => `<tr><td>${esc(itemName(k))}</td><td class="n">×${c.inv[k]}</td><td>${btn('sell', k, `Sell ${money(itemPrice(k) * ECON.sell)}`)}</td></tr>`).join('') || '<tr><td class="dim">Empty.</td></tr>'}</table></div>`;
  return h;
}
function rivals(c: Campaign): string {
  const card = (x: Hero) => { const p = x.pilot; return `<div class="pan"><h2><i class="sw" style="background:${x.suit.col}"></i> ${esc(p.name)}</h2><div>${x.status === 'dead' ? tag('Dead', 'r') : tag(rankName(x), 'y')}${x.status === 'active' && p.injured ? tag('Recovering', 'g') : ''}${x.scouted ? tag(`${LINEAGES[x.suit.lineage].n} Gen ${x.suit.gen}`) : tag('Never fought')}</div>
    ${x.scouted ? `<p class="small">Reaction ${Math.floor(p.stats.re)} · Shooting ${Math.floor(p.stats.sh)} · Melee ${Math.floor(p.stats.me)}</p>
      ${p.scars.length ? `<p class="small">${p.scars.map(s => tag(s.k === 'adapted' ? `Adapted vs ${METHOD_NAMES[s.method!]}` : s.k === 'augmented' ? 'Augmented' : `${s.k === 'grudge' ? 'Grudge:' : 'Fears'} ${s.vsName}`, s.k === 'fear' ? 'g' : 'r')).join('')}</p>` : ''}
      ${Object.keys(p.triumphs).length ? `<p class="small">${(Object.keys(p.triumphs) as Method[]).map(m => tag(`${TRIUMPH_STEP[p.triumphs[m]!]} ${METHOD_NAMES[m]}`, 'y')).join('')}</p>` : ''}` : '<p class="small dim">No intel until you meet them in battle.</p>'}
    ${x.history.length ? `<ul class="small dim">${x.history.slice(-4).map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}</div>`; };
  const a = c.rivals.filter(x => x.status === 'active'), d = c.rivals.filter(x => x.status === 'dead');
  return `<p class="dim small">Enemy aces who survive a battle come back changed: adapted to how they lost, or with better weapons in the style they won with.</p><div class="grid">${a.map(card).join('') || '<p class="dim">No known enemy aces.</p>'}</div>${d.length ? `<h2 style="margin-top:18px">Fallen</h2><div class="grid">${d.map(card).join('')}</div>` : ''}`;
}
function log(c: Campaign): string {
  return `<div class="grid"><div class="pan"><h2>Weeks</h2>${[...c.log].reverse().slice(0, 14).map(l => `<p class="small"><b>Week ${l.week}</b> <span class="${l.net < 0 ? 'bad' : 'good'}">${l.net >= 0 ? '+' : ''}${money(l.net)}</span><br>${l.lines.map(esc).join('<br>')}</p>`).join('') || '<p class="dim">Nothing yet.</p>'}</div>
    <div class="pan"><h2>Memorial</h2>${c.memorial.map(m => `<p class="small">${esc(m)}</p>`).join('') || '<p class="dim">No one lost.</p>'}</div>
    <div class="pan"><h2>Save</h2><p class="small dim">The game saves in this browser after every week. Copy this code to move the campaign to another device.</p><textarea readonly id="exp">${esc(btoa(unescape(encodeURIComponent(JSON.stringify(c)))))}</textarea>
      <div class="row"><span class="small">Difficulty</span>${btn('easy', '0', 'Normal', c.easy ? '' : 'on')}${btn('easy', '1', 'Easier (a quarter fewer enemies)', c.easy ? 'on' : '')}</div><div class="row">${btn('copy', '', 'Copy save code')}${btn('tomenu', '', 'Main menu')}${btn('abandon', '', 'Abandon campaign', 'warn')}</div></div></div>`;
}
function base(c: Campaign): string {
  const f = FACTIONS[c.faction], body = ({ missions, army, hangar, factory, rivals, log } as Record<string, (c: Campaign) => string>)[S.tab](c);
  return `<div class="page"><div class="bar-top"><div class="hdr"><b>${esc(c.name)}</b><span class="dim"><i class="sw" style="background:${f.col}"></i><span class="fac">${f.n}</span></span><span class="spacer"></span><span class="kv"><i>Week</i>${String(c.week).padStart(2, '0')}</span><span class="kv ${c.funds < 0 ? 'bad' : ''}"><i>Funds</i>${money(c.funds)}</span>${themeBtn()}</div>
    <div class="tabs">${TABS.map(t => btn('tab', t[0], t[1] + (t[0] === 'missions' && c.pending.length ? ' •' : t[0] === 'army' && c.heroes.some(h => h.pilot.points > 0) ? ' •' : ''), S.tab === t[0] ? 'on' : '')).join('')}</div></div>${body}</div>`;
}
function brief(c: Campaign, m: Mission): string {
  const n = S.sel.squads.length + S.sel.heroes.length;
  return `<div class="page"><div class="hdr"><b>${esc(m.name)}</b><span>${TYPE_NAMES[m.type]}</span>${m.pay ? `<span class="good">Pays ${money(m.pay)}</span>` : ''}</div>
    <p>${esc(m.desc)}</p><p class="dim small">${intel(c, m)}</p><h3>Who goes (${n}/20 cards)</h3>
    <div class="grid">${c.heroes.map(h => { const ok = heroReady(h), on = S.sel.heroes.includes(h.id); return `<div class="pan"><label><input type="checkbox" data-c="pick" data-h="${h.id}" ${on ? 'checked' : ''} ${ok ? '' : 'disabled'}> <b>★ ${esc(h.pilot.name)}</b></label> ${tag(rankName(h), 'y')}${ok ? '' : tag(h.pilot.injured ? 'Injured' : 'Suit being rebuilt', 'r')}<br><span class="small dim">${LINEAGES[h.suit.lineage].n} Gen ${h.suit.gen} · ${h.set.ai ? 'AI controls' : 'your orders'}</span></div>`; }).join('')}
    ${c.squads.map(s => { const ok = s.suits > 0, on = S.sel.squads.includes(s.id); return `<div class="pan"><label><input type="checkbox" data-c="pick" data-h="${s.id}" ${on ? 'checked' : ''} ${ok ? '' : 'disabled'}> <b>${s.elite ? '★ ' : ''}${esc(s.name)}</b></label> ${tag(VARIANTS[s.variant].name)}<br><span class="small ${s.suits < 5 ? 'bad' : 'dim'}">${s.suits}/5 suits</span> <span class="small dim">· ${SQUAD_RANK_NAMES[s.rank]} · ${s.ai ? 'AI controls' : 'your orders'}</span></div>`; }).join('')}</div>
    <p class="small dim">You place your units on the map next. Control (AI or you) can be changed per card during the battle.</p><div class="row">${btn('back', '', 'Back')}${btn('deploy', '', 'Go to deployment', 'go', n === 0)}</div></div>`;
}
function report(r: Report): string {
  const title = r.outcome === 'win' ? 'Mission complete' : r.outcome === 'lose' ? 'Mission failed' : r.outcome === 'retreat' ? 'Retreated' : 'Draw';
  return `<div class="page"><div class="hero-band"><h1 class="${r.outcome === 'win' ? 'good' : r.outcome === 'lose' ? 'bad' : ''}">${title}</h1><p>${esc(r.title)} — ${esc(r.why)}.</p></div><div class="grid">
    ${r.money.length ? `<div class="pan"><h2>Money</h2><table>${r.money.map(m => `<tr><td>${esc(m[0])}</td><td class="n ${m[1] < 0 ? 'bad' : 'good'}">${m[1] > 0 ? '+' : ''}${money(m[1])}</td></tr>`).join('')}<tr><td><b>Mission earned</b></td><td class="n"><b>${r.earned > 0 ? '+' : ''}${money(r.earned)}</b></td></tr></table></div>` : ''}
    ${r.costs.length ? `<div class="pan"><h2>This week's running costs</h2><p class="small dim">Paid every week, whatever you do with it.</p><table>${r.costs.map(m => `<tr><td>${esc(m[0])}</td><td class="n ${m[1] < 0 ? 'bad' : 'good'}">${m[1] > 0 ? '+' : ''}${money(m[1])}</td></tr>`).join('')}<tr><td><b>Week's result</b></td><td class="n"><b>${r.net > 0 ? '+' : ''}${money(r.net)}</b></td></tr></table></div>` : ''}
    ${r.sections.map(s => `<div class="pan"><h2>${esc(s.h)}</h2><ul class="small">${s.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul></div>`).join('')}</div><p>${btn('continue2', '', S.c ? 'Back to base' : 'Main menu', 'go')}</p></div>`;
}

/* ---------- battles ---------- */
function fight(c: Campaign, m: Mission) {
  const setup = buildSetup(c, m, S.sel), G = createBattle(setup), mine = FACTIONS[c.faction], foe = FACTIONS[1 - c.faction];
  S.screen = 'battle'; root.innerHTML = '';
  S.unmount = mountBattle(root, G, { title: m.name, objective: m.desc, colors: [mine, foe], factions: [c.faction, 1 - c.faction], canRetreat: true, onEnd: (res: BattleResult) => {
    S.unmount?.(); S.unmount = null;
    for (const u of G.U) { if (u.side !== 0) continue; const s = c.squads.find(q => q.id === u.ref), h = c.heroes.find(q => q.id === u.ref); if (s) { s.ai = u.ai; s.aggr = u.aggr; } if (h) { h.set.ai = u.ai; h.set.aggr = u.aggr; h.set.pursuit = u.pursuit; } }
    S.report = applyResult(c, m, res); save(c); S.mission = null; S.screen = 'report'; render();
  } });
}
function skirmish() {
  const seed = (Math.random() * 2 ** 31) | 0, c = newCampaign('Skirmish', 0, seed), r = new RNG(seed);
  const armyOf = (side: number): ArmyDef => ({ ship: true, squads: (['M', 'A', 'H', 'A', 'M', 'S', 'T', 'B'] as VarKey[]).map((v, i): SquadDef => ({ ref: `${side}-${i}`, name: VARIANTS[v].name, variant: v, suits: 5, rank: r.int(2), ai: side === 1, aggr: 1, elite: i === 3 ? { name: 'Cdr', co: 5 } : null })),
    heroes: [heroDef(side ? c.rivals[r.int(3)] : c.heroes[0])] });
  const G = createBattle({ seed, terrain: genTerrain(seed), type: 'skirmish', armies: [armyOf(0), armyOf(1)], fx: true });
  S.screen = 'battle'; root.innerHTML = '';
  S.unmount = mountBattle(root, G, { title: 'Quick battle', objective: 'Destroy the enemy mothership, or break every enemy unit.', colors: [FACTIONS[0], FACTIONS[1]], canRetreat: true, onEnd: res => {
    S.unmount?.(); S.unmount = null; const lost = (s: number) => res.units.filter(u => u.side === s && u.type === 'sq').reduce((n, u) => n + (5 - u.suits), 0);
    S.report = { title: 'Quick battle', outcome: res.outcome, why: res.why, costs: [], earned: 0, sections: [{ h: 'Losses', lines: [`You lost ${lost(0)} suits`, `The enemy lost ${lost(1)} suits`, ...res.duels.map(d => `Ace duel: ${res.units.find(u => u.ref === d.win)?.name} ${d.kind === 'destroyed' ? 'shot down' : 'drove off'} ${res.units.find(u => u.ref === d.lose)?.name}`)] }], money: [], net: 0 };
    S.screen = 'report'; render();
  } });
}

/* ---------- actions ---------- */
function act(a: string, v: string) {
  const c = S.c;
  if (a === 'theme') flipTheme();
  else if (a === 'continue') { S.c = load(); if (S.c) { if (!S.c.board.length) genBoard(S.c); S.screen = 'base'; } }
  else if (a === 'faction') S.faction = +v as Side;
  else if (a === 'easy' && S.screen === 'menu') S.easy = v === '1';
  else if (a === 'new') { const name = (document.getElementById('cname') as HTMLInputElement).value.trim(); S.c = newCampaign(name, S.faction, (Math.random() * 2 ** 31) | 0); S.c.easy = S.easy; genBoard(S.c); save(S.c); S.tab = 'missions'; S.screen = 'base'; }
  else if (a === 'skirmish') { S.c = null; skirmish(); return; }
  else if (a === 'showimport') S.showImport = true;
  else if (a === 'import') { let p: Campaign | null = null; try { p = parse(decodeURIComponent(escape(atob((document.getElementById('imp') as HTMLTextAreaElement).value.trim())))); } catch { p = null; } if (p) { S.c = p; save(p); S.screen = 'base'; } else return toast('That save code could not be read'); }
  else if (a === 'continue2') { S.report = null; S.screen = S.c ? 'base' : 'menu'; S.tab = 'missions'; }
  else if (!c) return;
  else if (a === 'msel') S.msel = v;
  else if (a === 'hsel') { S.hsel = v; S.slot = ''; }
  else if (a === 'slot') S.slot = S.slot === v ? '' : v;
  else if (a === 'setpart') { const [id, sl, val] = v.split('|'), hh = c.heroes.find(q => q.id === id); if (!hh) return; const e = setPart(c, hh, sl as Slot, val); if (e) return toast(e); S.slot = ''; save(c); }
  else if (a === 'tab') { S.tab = v; S.slot = ''; const pg = root.querySelector('.page'); if (pg) pg.scrollTop = 0; }
  else if (a === 'tomenu') { save(c); S.screen = 'menu'; }
  else if (a === 'abandon') { wipe(); S.c = null; S.screen = 'menu'; }
  else if (a === 'copy') { const t = (document.getElementById('exp') as HTMLTextAreaElement); t.select(); navigator.clipboard?.writeText(t.value).then(() => toast('Save code copied'), () => toast('Select the code and copy it by hand')); return; }
  else if (a === 'take') { const m = c.board.find(x => x.id === v); if (!m) return; S.mission = m; S.sel = { squads: c.squads.filter(s => s.suits > 0).slice(0, 20 - c.heroes.length).map(s => s.id), heroes: c.heroes.filter(heroReady).map(h => h.id) }; S.screen = 'brief'; }
  else if (a === 'rest') { endWeek(c); save(c); }
  else if (a === 'back') { S.mission = null; S.screen = 'base'; }
  else if (a === 'deploy') { if (S.mission) { fight(c, S.mission); return; } }
  else {
    const [id, arg] = v.split(':'), h = c.heroes.find(x => x.id === id), s = c.squads.find(x => x.id === v);
    let e = '';
    if (a === 'refill' && s) e = refill(c, s);
    else if (a === 'refillall') { for (const q of c.squads) if (q.suits < 5) e = refill(c, q) || e; }
    else if (a === 'disband') disband(c, v);
    else if (a === 'sqai' && s) s.ai = !s.ai;
    else if (a === 'buysq') e = buySquad(c, v as VarKey);
    else if (a === 'buy') e = buyItem(c, v);
    else if (a === 'sell') sellItem(c, v);
    else if (a === 'hq') e = upgradeHQ(c);
    else if (a === 'research') e = startResearch(c, v as VarKey);
    else if (a === 'easy') c.easy = v === '1';
    else if (a === 'bp') e = buyBlueprint(c);
    else if (a === 'point' && h) e = spendPoint(h, arg as keyof Stats);
    else if (a === 'refit' && h) e = refit(c, h, arg as Lineage);
    else if (a === 'retune' && h) e = retune(c, h);
    else if (a === 'gen2' && h) e = upgradeGen2(c, h, arg as Lineage, false);
    else if (a === 'proto' && h) e = upgradeGen2(c, h, arg as Lineage, true);
    else if (a === 'gen3' && h) e = buildGen3(c, h, arg as Lineage);
    else if (a === 'promote') { const p = c.pending[+id]; if (p) e = promote(c, p, arg); }
    save(c);
    if (e) return toast(e);
  }
  render();
}
function change(el: HTMLSelectElement | HTMLInputElement) {
  const c = S.c, k = el.dataset.c, id = el.dataset.h!; if (!c || !k) return;
  const h = c.heroes.find(x => x.id === id);
  if (k === 'pick') { const on = (el as HTMLInputElement).checked, l = c.heroes.some(x => x.id === id) ? S.sel.heroes : S.sel.squads, i = l.indexOf(id); if (on && i < 0) { if (S.sel.squads.length + S.sel.heroes.length >= 20) { toast('20 cards at most'); return; } l.push(id); } else if (!on && i >= 0) l.splice(i, 1); }
  else if (!h) return;
  else if (k === 'part') { const e = setPart(c, h, el.dataset.slot as Slot, el.value); if (e) { toast(e); return; } }
  else if (k === 'heroai') h.set.ai = el.value === '1';
  else if (k === 'pursuit') h.set.pursuit = el.value as Pursuit;
  else if (k === 'heroaggr') h.set.aggr = +el.value;
  save(c); render();
}
function render() {
  if (S.screen === 'battle') return;
  const y = root.querySelector('.page')?.scrollTop ?? 0;
  root.innerHTML = (S.screen === 'menu' ? menu() : S.screen === 'report' && S.report ? report(S.report) : S.screen === 'brief' && S.c && S.mission ? brief(S.c, S.mission) : S.c ? base(S.c) : menu()) + (S.toast ? `<div class="toast">${esc(S.toast)}</div>` : '');
  const p = root.querySelector('.page'); if (p) p.scrollTop = y;
}
root.addEventListener('click', e => { if (S.screen === 'battle') return; const el = (e.target as HTMLElement).closest('[data-a]') as HTMLElement | null; if (el && !(el as HTMLButtonElement).disabled) act(el.dataset.a!, el.dataset.v ?? ''); });
root.addEventListener('change', e => { if (S.screen === 'battle') return; change(e.target as HTMLSelectElement); });
render();
