// Headless checks: AI vs AI battles and an auto-played campaign. Run with `npm test`.
import { DT, RNG, RULES } from '../src/core/config';
import type { ArmyDef, BattleResult, Campaign, Life, Mission, SquadDef, VarKey } from '../src/core/types';
import { FUSED, RICH, TALENTS, leadLend, talBag, TALENT_CAP, TALENT_KEYS, acceptMentor, aceMods, gainTalent, gift, giftOf, inherit, leadFate, leadMods, lifeRecord, lifeTitle, mentorOffers, mentorTeachCap, newLead, talentOffer, teach } from '../src/campaign/life';
import { createBattle, result, step } from '../src/sim/battle';
import { LEGENDS, arenaSetup, bondsOf } from '../src/campaign/legends';
import { RUN_PTS } from '../src/campaign/meta';
import { genTerrain } from '../src/sim/terrain';
import { heroDef, newCampaign, newHero, newPilot, recordEffects } from '../src/campaign/state';
import { grit } from '../src/campaign/postbattle';

function skirmish(seed: number, verbose = false, smart: [boolean, boolean] = [true, true], aces = true) {
  const c = newCampaign('Test', 0, seed, true), r = new RNG(seed);
  const army = (side: number): ArmyDef => ({ ship: true, squads: (['M', 'A', 'H', 'A', 'M', 'S', 'T', 'B'] as VarKey[]).map((v, i): SquadDef => ({ ref: `${side}-${i}`, name: v, variant: v, suits: 5, rank: r.int(2), ai: true, aggr: 1 })),
    heroes: aces ? [heroDef(side ? c.rivals[seed % 3] : { ...c.heroes[0], set: { ...c.heroes[0].set, ai: true } })] : [] });
  const G = createBattle({ seed, terrain: genTerrain(seed), type: 'skirmish', armies: [army(0), army(1)], cmdAI: [true, true], skipDeploy: true, smart });
  let n = 0; while (!G.over && n++ < 20 * 60 * 21) step(G);
  const res = result(G);
  if (verbose) console.log(seed, res.outcome, res.why, Math.round(G.t) + 's', G.U.filter(u => u.type === 'hero').map(u => `${u.name} hp${Math.round(u.hp)} f${Math.round(u.focus)} ${u.dead ? (u.kia ? 'KIA' : 'down') : u.state}`).join(' | '), 'kills', res.units.filter(u => u.type === 'hero').map(u => u.rec.kills.reduce((a, b) => a + b, 0) + '/' + Math.round(u.rec.total)).join(' '), 'duels', res.duels.length);
  return res;
}
const t0 = Date.now(), tally: Record<string, number> = {}; let time = 0, down = 0, kia = 0, hk = 0;
for (let s = 1; s <= 30; s++) { const r = skirmish(s * 7919, s <= 4); tally[r.outcome] = (tally[r.outcome] || 0) + 1; time += r.t; for (const u of r.units) if (u.type === 'hero') { down += +u.destroyed; kia += +u.kia; hk += u.rec.kills.reduce((a, b) => a + b, 0); } }
console.log('heroes shot down', down, '/60, KIA', kia, ', avg kills', (hk / 60).toFixed(1));
console.log('skirmish outcomes', tally, 'avg battle', Math.round(time / 30) + 's', 'cpu', Date.now() - t0, 'ms', 'DT', DT);

/* ---------- auto-played campaigns ---------- */
import { applyResult, lineageOf , avenger, RELATIONS, featsOf, KIN, thirdAce } from '../src/campaign/postbattle';
import { buildSetup, contractPay, genBoard, lastStory, lootTier, storyNote } from '../src/campaign/missions';
import { EVADE, blankMeta, buyMeta, runPoints } from '../src/campaign/meta';
import { partOptions, upgradeGen, refit, restyle, setPart, takeFitNote, buySquad, promote, refill, spendPoint, upgradeGen2, gen2Ready, upgradeHQ, buyBlueprint, buildGen3, capValue, sellCaptured, spareCaptured, studyBlock, studyCaptured, setLead, disband } from '../src/campaign/actions';
import type { Slot } from '../src/campaign/actions';
import { genCeil, heroReady, parse, suitLocks, suitSpec } from '../src/campaign/state';
import { ECON, STAT_KEYS } from '../src/core/config';

function campaign(seed: number, weeks: number, verbose: boolean) {
  let c = newCampaign('Auto', (seed % 2) as 0 | 1, seed); genBoard(c);
  const out: Record<string, number> = {};
  for (let w = 0; w < weeks; w++) {
    if (c.over) break; // the run has had its final battle
    for (const s of c.squads) if (s.suits < 5) refill(c, s);
    for (const p of [...c.pending]) { if (p.path === 'ace' && c.heroes.length >= c.hq) upgradeHQ(c); if (promote(c, p, p.path === 'ace' ? 'new' : 'elite')) promote(c, p, 'stay'); }
    for (const h of c.heroes) { while (h.pilot.points > 0) if (spendPoint(h, STAT_KEYS[(h.pilot.points + w) % 5])) break; if (gen2Ready(h) && c.funds > 40000) upgradeGen2(c, h, lineageOf(h.pilot.profile), false); }
    if (c.bpOffer && c.funds > 200000 && c.heroes[0]) { const l = c.bpOffer; buyBlueprint(c); buildGen3(c, c.heroes[0], l); }
    while (c.funds > 25000 && c.squads.length < 14) buySquad(c, (['A', 'M', 'H', 'S', 'B', 'T'] as const)[c.squads.length % 6]);
    const strength = c.squads.reduce((n, s) => n + s.suits, 0);
    const pick = c.board.filter(m => m.type !== 'scrap' && m.squads.length * 5 <= strength * 1.15).sort((a, b) => b.pay - a.pay)[0] ?? c.board.find(m => m.type === 'scrap') ?? c.board[0];
    const setup = buildSetup(c, pick, { squads: c.squads.map(s => s.id), heroes: c.heroes.filter(heroReady).map(h => h.id) });
    setup.fx = false; setup.cmdAI = [true, true]; setup.skipDeploy = true; for (const s of setup.armies[0].squads) s.ai = true; for (const h of setup.armies[0].heroes) { h.ai = true; h.pursuit = 'judge'; }
    const G = createBattle(setup); let n = 0; while (!G.over && n++ < 20 * 60 * 21) step(G);
    const res = result(G), rep = applyResult(c, pick, res);
    out[`${pick.type}:${res.outcome}`] = (out[`${pick.type}:${res.outcome}`] || 0) + 1;
    if (verbose) console.log(`wk${c.week - 1} ${pick.type} d${pick.diff} ${res.outcome} (${Math.round(res.t)}s) net ${rep.net} funds ${Math.round(c.funds)} squads ${c.squads.length} heroes ${c.heroes.map(h => `${h.pilot.name.split(' ')[0]}:r${h.pilot.rank}:${h.suit.lineage}${h.suit.gen}`).join(',')} rivals ${c.rivals.filter(r => r.status === 'active').length}/${c.rivals.length}`);
    c = parse(JSON.stringify(c))!; // every week survives a save and load
    for (const h of [...c.heroes, ...c.rivals]) { const s = suitSpec(h.pilot, h.suit); if (!s.ok || !isFinite(s.hp)) throw new Error('bad suit ' + h.pilot.name); }
    if (!isFinite(c.funds)) throw new Error('funds NaN');
    for (const s of c.squads) if (s.gains.length !== s.rank * 3) throw new Error(`squad ${s.name}: ${s.gains.length} stat points at rank ${s.rank}`);
  }
  return { c, out };
}
const t1 = Date.now();
for (const seed of [11, 22, 33, 44]) {
  const { c, out } = campaign(seed, 18, seed === 11);
  console.log('campaign', seed, 'week', c.week, 'funds', Math.round(c.funds), 'won', c.won, 'story', c.storyDone, JSON.stringify(out), 'memorial', c.memorial.length, 'rival scars', c.rivals.map(r => r.pilot.scars.map(s => s.k[0]).join('') + '/' + Object.values(r.pilot.triumphs).join('')).join(' '), 'inv', JSON.stringify(c.inv));
}
console.log('campaign cpu', Date.now() - t1, 'ms');

/* ---------- pursuit prompt, chase and landings ---------- */
import { beginReturn, resolvePrompt, startFight } from '../src/sim/battle';
{
  const c = newCampaign('P', 0, 5, true), mk = (h: typeof c.heroes[0], ai: boolean) => ({ ...heroDef(h), ai, pursuit: (ai ? 'judge' : 'ask') as 'ask' | 'judge' });
  const G = createBattle({ seed: 5, terrain: { hills: [], forests: [], water: [], blds: [] }, type: 'skirmish', armies: [{ ship: true, squads: [], heroes: [{ ...mk(c.heroes[0], false), x: 400, y: 300 }] }, { ship: true, squads: [], heroes: [{ ...mk(c.rivals[1], true), x: 430, y: 300 }] }] });
  startFight(G);
  const me = G.U.find(u => u.type === 'hero' && u.side === 0)!, foe = G.U.find(u => u.type === 'hero' && u.side === 1)!;
  me.target = foe; foe.hp = foe.max * 0.3; for (let i = 0; i < 5; i++) step(G);
  if (foe.state !== 'returning') beginReturn(G, foe);
  if (G.prompts.length !== 1) throw new Error('expected a pursuit prompt, got ' + G.prompts.length);
  console.log('pursuit prompt:', G.prompts[0].chase ? 'recommend pursue' : 'recommend let go', '—', G.prompts[0].reason);
  resolvePrompt(G, G.prompts[0], 'pursue'); if (!me.chase) throw new Error('chase did not start');
  let n = 0; while (me.chase && n++ < 20 * 60) step(G);
  console.log('chase ended after', (n / 20).toFixed(1), 's; target', foe.dead ? (foe.kia ? 'killed' : 'shot down') : foe.state, '| duels', JSON.stringify(G.duels));
  const tally2: Record<string, number> = {};
  for (let k = 0; k < 300; k++) {
    const B = createBattle({ seed: 100 + k, terrain: { hills: [], forests: [], water: [], blds: [] }, type: 'skirmish', skipDeploy: true, armies: [{ ship: true, squads: [], heroes: [{ ...mk(c.heroes[0], false), x: 110, y: 300 }] }, { ship: true, squads: [{ ref: 'e', name: 'A', variant: 'A', suits: 5, rank: 0, ai: false, aggr: 1 }], heroes: [] }] });
    const h = B.U.find(u => u.type === 'hero')!; h.hp = h.max * 0.35; h.focus = 10; beginReturn(B, h, true);
    for (let i = 0; i < 200 && h.state === 'returning' && !h.dead; i++) step(B);
    const r = h.crashed ? 'crash' : h.dockT > 25 ? 'hard' : h.state === 'docked' ? 'clean' : 'none'; tally2[r] = (tally2[r] || 0) + 1;
  }
  console.log('emergency landings at 35% HP, low Focus:', tally2);
}

/* ---------- getting round buildings ---------- */
import { orderGuard, orderMove } from '../src/sim/battle';
{
  const walls = { hills: [], forests: [], water: [], blds: [[440, 120, 30, 360], [600, 0, 24, 260], [600, 330, 24, 270]] as [number, number, number, number][] };
  const G = createBattle({ seed: 9, terrain: walls, type: 'skirmish', skipDeploy: true, armies: [{ ship: true, heroes: [], squads: [{ ref: 'a', name: 'A', variant: 'A', suits: 5, rank: 0, ai: false, aggr: 1, x: 380, y: 300 }, { ref: 'h', name: 'H', variant: 'H', suits: 5, rank: 0, ai: false, aggr: 1, x: 380, y: 200 }] }, { ship: true, heroes: [], squads: [{ ref: 'e', name: 'A', variant: 'A', suits: 5, rank: 0, ai: false, aggr: 1, x: 900, y: 560 }] }] });
  const mine = G.U.filter(u => u.side === 0 && u.type === 'sq');
  orderMove(G, mine, 720, 295);
  let n = 0; while (n++ < 20 * 90 && mine.some(u => Math.hypot(u.x - u.tx, u.y - u.ty) > 4)) step(G);
  const left = mine.map(u => Math.round(Math.hypot(u.x - u.tx, u.y - u.ty)));
  console.log('path round two walls:', left.every(d => d <= 4) ? `arrived in ${(n / 20).toFixed(0)} s` : `STUCK, still ${left} m away`);
  if (!left.every(d => d <= 4)) throw new Error('units got stuck on buildings');
}

/* ---------- scrap runs: the AI must actually collect, including with turrets or raiders about ---------- */
{
  const stats: Record<string, { banked: number; piles: number; n: number; flips: number }> = {};
  for (let seed = 1; seed <= 400 && Object.values(stats).reduce((a, s) => a + s.n, 0) < 24; seed++) {
    const c = newCampaign('S', 0, seed * 31); genBoard(c);
    const m = c.board.find(x => x.type === 'scrap')!, ev = m.event!; stats[ev] ??= { banked: 0, piles: 0, n: 0, flips: 0 };
    if (stats[ev].n >= 6) continue;
    const setup = buildSetup(c, m, { squads: c.squads.map(s => s.id), heroes: c.heroes.map(h => h.id) }); setup.fx = false; setup.skipDeploy = true;
    for (const h of setup.armies[0].heroes) h.ai = true;
    const G = createBattle(setup), sq = G.U.filter(u => u.side === 0 && u.type === 'sq'), dir = new Map(sq.map(u => [u.id, 0])); let flips = 0, n = 0;
    while (!G.over && n++ < 20 * 60 * 9) { step(G); if (n % 20 === 0) for (const u of sq) { const d = Math.sign(u.tx - u.x); if (d && dir.get(u.id) && d !== dir.get(u.id)) flips++; if (d) dir.set(u.id, d); } }
    stats[ev].banked += G.banked.length; stats[ev].piles += m.piles!.length; stats[ev].n++; stats[ev].flips += flips / sq.length;
  }
  for (const [ev, s] of Object.entries(stats)) console.log(`scrap (${ev}): banked ${s.banked}/${s.piles} over ${s.n} runs, direction changes per squad ${(s.flips / s.n).toFixed(1)}`);
  const t = stats.turrets; if (t && t.banked < t.piles * 0.6) console.log('SCRAP-AI-PROBLEM: turret missions bank too little');
}

/* ---------- is the smart AI actually better than the basic one? (same armies, no aces, both sides tried) ---------- */
{
  let smartWins = 0, basicWins = 0, draws = 0;
  for (let s = 1; s <= 40; s++) for (const smartSide of [0, 1]) {
    const r = skirmish(s * 104729, false, smartSide === 0 ? [true, false] : [false, true], false);
    const w = r.outcome === 'win' ? 0 : r.outcome === 'lose' ? 1 : -1;
    if (w < 0) draws++; else if (w === smartSide) smartWins++; else basicWins++;
  }
  console.log(`smart AI vs basic AI over 80 even battles: smart ${smartWins}, basic ${basicWins}, draws ${draws}`);
}
{
  const t: Record<string, number> = {}, t2: Record<string, number> = {};
  for (let s = 1; s <= 40; s++) { const r = skirmish(s * 15485863, false, [true, true], false); t[r.outcome] = (t[r.outcome] || 0) + 1; const q = skirmish(s * 15485863, false, [true, true], true); t2[q.outcome] = (t2[q.outcome] || 0) + 1; }
  console.log('side balance, smart both, no aces:', JSON.stringify(t), '| with aces (Kai vs a rival):', JSON.stringify(t2));
}

/* ---------- single-unit withdraw, research ---------- */
import { orderWithdraw } from '../src/sim/battle';
import { startResearch } from '../src/campaign/actions';
import { aceWage, endWeek, weeklyCost } from '../src/campaign/postbattle';
{
  const G = createBattle({ seed: 3, terrain: { hills: [], forests: [], water: [], blds: [] }, type: 'skirmish', skipDeploy: true, armies: [{ ship: true, heroes: [], squads: [{ ref: 'a', name: 'A', variant: 'A', suits: 5, rank: 0, ai: false, aggr: 1 }, { ref: 'b', name: 'B', variant: 'H', suits: 5, rank: 0, ai: false, aggr: 1, gen: 3 }] }, { ship: true, heroes: [], squads: [{ ref: 'e', name: 'A', variant: 'A', suits: 5, rank: 0, ai: false, aggr: 1 }] }] });
  const a = G.U.find(u => u.ref === 'a')!, b = G.U.find(u => u.ref === 'b')!; orderWithdraw(G, [a]);
  let n = 0; while (!a.gone && n++ < 20 * 60) step(G);
  const r = result(G).units.find(u => u.ref === 'a')!;
  if (!r.withdrew || r.suits !== 5) throw new Error('withdraw failed');
  console.log('withdraw: left the map in', (n / 20).toFixed(0), 's with', r.suits, 'suits | Gen 3 heavy suit HP', b.suits[0].max, 'armour', b.arm);
  const c = newCampaign('R', 0, 9); genBoard(c); c.funds = 100000;
  if (startResearch(c, 'A') || !startResearch(c, 'M')) throw new Error('research rules wrong');
  endWeek(c); endWeek(c); if (c.gens.A !== 2 || c.research) throw new Error('research did not finish');
  console.log('research: Assault Gen 2 finished after 2 weeks');
}

/* ---------- levelling: who gains what ---------- */
{
  const byRole: Record<string, Record<string, number>> = {}; let ups = 0, battles = 0, heroUps = 0;
  for (let s = 1; s <= 20; s++) {
    const r = skirmish(s * 6151); battles++;
    for (const u of r.units) { if (u.type === 'hero') { heroUps += u.ups.length; continue; } ups += u.ups.length / 3; const b = (byRole[u.kind] ??= {}); for (const k of u.ups) b[k] = (b[k] || 0) + 1; }
  }
  console.log(`level-ups in the field: ${(ups / battles).toFixed(1)} squad levels per battle (of 16 squads), ace stat points ${(heroUps / battles).toFixed(1)} per battle`);
  console.log('what each squad type learned:', Object.entries(byRole).map(([k, v]) => `${k}: ${Object.entries(v).sort((a, b) => b[1] - a[1]).map(([s, n]) => `${s}×${n}`).join(' ')}`).join(' | '));
}

/* ---------- dash-through: a melee squad runs through its target and comes out the far side ---------- */
{
  const sq = (ref: string, variant: VarKey, x: number): SquadDef => ({ ref, name: ref, variant, suits: 5, rank: 1, ai: true, aggr: 1, x, y: 300 });
  const G = createBattle({ seed: 5, terrain: { hills: [], forests: [], water: [], blds: [] }, type: 'skirmish', armies: [{ ship: true, squads: [sq('blades', 'M', 330)], heroes: [] }, { ship: true, squads: [sq('wall', 'H', 470)], heroes: [] }], cmdAI: [true, true], skipDeploy: true, fx: false } as Parameters<typeof createBattle>[0]);
  const me = G.U.find(u => u.name === 'blades')!, foe = G.U.find(u => u.name === 'wall')!; let n = 0, crossed = false, side0 = Math.sign(foe.x - me.x);
  while (!G.over && n++ < 20 * 40) { step(G); if (me.passN && Math.sign(foe.x - me.x) === -side0) crossed = true; }
  if (!me.passN || !me.passHitN || !crossed) throw new Error(`dash-through did not happen: runs ${me.passN}, strikes ${me.passHitN}, crossed ${crossed}`);
  console.log(`dash-through: ${me.passN} runs, ${me.passHitN} strikes in ${Math.round(G.t)} s, came out the far side: ${crossed}`);
}

/* ---------- a new campaign starts level: no aces on either side, every squad a recruit squad ---------- */
{
  const c = newCampaign('Level', 0, 77);
  if (c.heroes.length || c.rivals.length || c.squads.length !== 7 || c.squads.some(s => s.rank !== 0 || s.elite || s.xp !== 0)) throw new Error('a new campaign should start with seven recruit squads and no aces');
  console.log(`level start: ${c.squads.length} recruit squads, ${c.heroes.length} aces, ${c.rivals.length} enemy aces`);
}

/* ---------- Road to Ace counts half on a contract far below the army's level; commanders grow ---------- */
{
  const c0 = newCampaign('Grind', 0, 606); genBoard(c0);
  const m = c0.board.find(x => x.type !== 'scrap' && x.type !== 'story' && x.type !== 'hunt' )!; m.diff = 1;
  const setup = buildSetup(c0, m, { squads: c0.squads.map(s => s.id), heroes: [] }); setup.fx = false; setup.cmdAI = [true, true]; setup.skipDeploy = true; for (const s of setup.armies[0].squads) s.ai = true;
  const G = createBattle(setup); let n = 0; while (!G.over && n++ < 20 * 60 * 21) step(G);
  const res = result(G), alive = res.units.find(u => u.side === 0 && u.type === 'sq' && u.suits > 0)!;
  const run = (rep: number, cmdXp: number | null) => { const c: typeof c0 = JSON.parse(JSON.stringify(c0)); c.rep = rep; const s = c.squads.find(q => q.id === alive.ref)!; if (cmdXp !== null) s.elite = { name: 'Vale', co: 5, xp: cmdXp }; applyResult(c, c.board.find(x => x.id === m.id)!, JSON.parse(JSON.stringify(res))); return s; };
  const full = run(0, null).starXP, half = run(6, null).starXP, cmd = run(0, 299).elite!;
  if (!(full > 0) || Math.abs(half - full / 2) > 0.01) throw new Error(`easy contracts should give half the Road to Ace progress: full ${full}, easy ${half}`);
  if (cmd.lvl !== 1 || cmd.co !== 6 || cmd.gains?.length !== 1) throw new Error('a commander should gain a level, reach and one squad stat: ' + JSON.stringify(cmd));
  console.log(`road to ace: +${full.toFixed(0)} at the army's level, +${half.toFixed(0)} on a contract far below it; commander level ${cmd.lvl}, reach ${cmd.co}, squad bonus ${cmd.gains}`);
}

/* ---------- contract pay follows the enemy force; the board offers every star level up to one above the army's ---------- */
{
  const stars = (c: ReturnType<typeof newCampaign>) => c.board.filter(m => m.type === 'assault' || m.type === 'capture' || m.type === 'hold').map(m => m.diff).sort().join('');
  const early = newCampaign('Pay', 0, 909); early.rep = 8; genBoard(early);
  const late: typeof early = JSON.parse(JSON.stringify(early)); late.week = 24; late.board = []; genBoard(late);
  if (stars(early) !== '12345') throw new Error('a proven army should be offered every star level, got ' + stars(early));
  const fresh = newCampaign('Pay', 0, 910); genBoard(fresh);
  if (stars(fresh) !== '12') throw new Error('a new army should be offered 1 and 2 stars, got ' + stars(fresh));
  const pay = (c: typeof early, d: number) => { const m = c.board.find(x => x.diff === d && x.type !== 'story' && x.type !== 'hunt')!; return m.pay / (m.type === 'hold' ? ECON.holdPay : 1); };
  for (const c of [early, late]) for (let d = 2; d <= 5; d++) if (!(pay(c, d) > pay(c, d - 1))) throw new Error(`a ${d}-star contract should pay more than a ${d - 1}-star one`);
  for (const m of early.board) if (m.type !== 'scrap' && m.pay !== contractPay(m.type, m.squads)) throw new Error('contract pay should come from the enemy force');
  if (!(pay(late, 4) > pay(early, 4) * 1.3)) throw new Error('4-star pay should grow as the enemy escalates over the weeks');
  { const m3 = late.board.find(x => x.diff === 3 && x.type !== 'story' && x.type !== 'hunt')!; if (m3.squads.some(q => q.rank > 2 || (q.gen ?? 1) > 1)) throw new Error('3-star enemies should not gain rank or newer suits over the weeks'); }
  if (pay(early, 1) > 16000 || pay(early, 2) > 26000) throw new Error('easy contracts should stay cheap');
  const size = (c: typeof early, d: number) => { const m = c.board.find(x => x.diff === d && (x.type === 'assault' || x.type === 'capture' || x.type === 'hold'))!; return m.squads.length / (m.type === 'hold' ? 1.3 : 1); };
  if (Math.round(size(late, 3)) !== 9 || !(size(late, 4) > size(early, 4))) throw new Error(`3-star contracts should stay the same size while 4-star ones grow: ${size(late, 3)}, ${size(early, 4)} → ${size(late, 4)}`);
  console.log(`contract pay: week 1 ${[1, 2, 3, 4, 5].map(d => Math.round(pay(early, d) / 100) / 10 + 'k').join(' / ')}; week 24 ${[1, 2, 3, 4, 5].map(d => Math.round(pay(late, d) / 100) / 10 + 'k').join(' / ')} (1 to 5 stars, hold bonus removed)`);
}

/* ---------- the debrief carries one row per unit that fought ---------- */
{
  const c = newCampaign('Rows', 0, 515); genBoard(c);
  const m = c.board.find(x => x.diff === 1)!, setup = buildSetup(c, m, { squads: c.squads.map(s => s.id), heroes: [] }); setup.fx = false; setup.cmdAI = [true, true]; setup.skipDeploy = true; for (const s of setup.armies[0].squads) s.ai = true;
  const before = new Map(c.squads.map(s => [s.name, { suits: s.suits, rank: s.rank }]));
  const G = createBattle(setup); let n = 0; while (!G.over && n++ < 20 * 60 * 21) step(G);
  const rep = applyResult(c, m, result(G)), rows = rep.units ?? [];
  if (rows.length !== before.size) throw new Error(`the debrief should have a row for each of the ${before.size} squads, got ${rows.length}`);
  for (const r of rows) { const b = before.get(r.name)!, s = c.squads.find(q => q.name === r.name)!; if (r.was !== b.suits || r.now + r.back !== s.suits || r.lv0 !== b.rank || r.lv1 !== s.rank || (r.lv1 > r.lv0) !== (r.ups.length > 0)) throw new Error('debrief row does not match the squad: ' + JSON.stringify(r)); }
  console.log(`debrief rows: ${rows.length} squads, ${rows.reduce((a, r) => a + r.was - r.now, 0)} suits lost, ${rows.filter(r => r.lv1 > r.lv0).length} levelled up`);
}

/* ---------- after a won battle, half of each squad's lost suits come back; after a lost one, none ---------- */
{
  const c0 = newCampaign('Recover', 0, 717); genBoard(c0);
  const m = c0.board.find(x => x.diff === 2)!, setup = buildSetup(c0, m, { squads: c0.squads.map(s => s.id), heroes: [] }); setup.fx = false; setup.cmdAI = [true, true]; setup.skipDeploy = true; for (const s of setup.armies[0].squads) s.ai = true;
  const G = createBattle(setup); let n = 0; while (!G.over && n++ < 20 * 60 * 21) step(G);
  const res = result(G), left = new Map(res.units.filter(u => u.side === 0 && u.type === 'sq').map(u => [u.ref, u.suits]));
  const run = (outcome: 'win' | 'lose') => { const c: typeof c0 = JSON.parse(JSON.stringify(c0)); applyResult(c, c.board.find(x => x.id === m.id)!, { ...JSON.parse(JSON.stringify(res)), outcome }); return c; };
  const won = run('win'), lostC = run('lose'); let fell = 0, back = 0;
  for (const s of c0.squads) {
    const f = s.suits - left.get(s.id)!, w = won.squads.find(q => q.id === s.id)!, l = lostC.squads.find(q => q.id === s.id)!; fell += f; back += w.suits - left.get(s.id)!;
    if (w.suits !== left.get(s.id)! + Math.floor(f * ECON.recover)) throw new Error(`${s.name} lost ${f} suits in a won battle and should get ${Math.floor(f * ECON.recover)} back, has ${w.suits}`);
    if (l.suits !== left.get(s.id)!) throw new Error('nothing should be recovered after a lost battle');
  }
  if (!fell) throw new Error('the recovery test needs a battle with losses');
  console.log(`field recovery: ${fell} suits lost in the battle, ${back} recovered after a win, 0 after a defeat`);
}

/* ---------- a unit that has just fired can be seen from anywhere; a squad shot from beyond its reach goes for the shooter ---------- */
{
  const mk = (hit: boolean) => {
    const sq = (side: number, v: VarKey): SquadDef => ({ ref: `${side}`, name: v, variant: v, suits: 5, rank: 1, ai: true, aggr: 1 });
    const G = createBattle({ seed: 4242, terrain: { hills: [], forests: [], water: [], blds: [] }, type: 'skirmish', armies: [{ ship: false, squads: [sq(0, 'A')], heroes: [] }, { ship: false, squads: [sq(1, 'S')], heroes: [] }], cmdAI: [false, false], skipDeploy: true });
    const a = G.U.find(u => u.side === 0 && u.type === 'sq')!, s = G.U.find(u => u.side === 1 && u.type === 'sq')!;
    G.stance[0] = 'hold'; G.stance[1] = 'hold';
    Object.assign(a, { x: 200, y: 300, tx: 200, ty: 300, ax: 200, ay: 300 }); Object.assign(s, { x: 560, y: 300, tx: 560, ty: 300, ax: 560, ay: 300 });
    let seen = false;
    for (let i = 0; i < 20 * 8; i++) { if (hit) { s.firedT = 5; a.lastHit.set(s.id, G.t); } step(G); if (s.vis[0]) seen = true; }
    return { moved: a.x - 200, seen };
  };
  const quiet = mk(false), sniped = mk(true);
  if (quiet.seen || Math.abs(quiet.moved) > 5) throw new Error(`a squad holding its post with nothing in sight should stay put and see nothing 360 m away: moved ${quiet.moved.toFixed(0)}, seen ${quiet.seen}`);
  if (!sniped.seen) throw new Error('a unit that has just fired should be visible to the enemy');
  if (!(sniped.moved > 40)) throw new Error(`a squad being shot from far away should go for the shooter, moved ${sniped.moved.toFixed(0)} m`);
  console.log(`shot from afar: holding squad moved ${quiet.moved.toFixed(0)} m when left alone, ${sniped.moved.toFixed(0)} m towards a sniper 360 m away in 8 s; the sniper was seen: ${sniped.seen}`);
}

/* ---------- a killed ace is gone with the suit; nobody takes the seat ---------- */
{
  const c = newCampaign('Fallen', 0, 929, true); genBoard(c);
  const h = c.heroes[0], name = h.pilot.name, m = c.board.find(x => x.diff === 1)!, setup = buildSetup(c, m, { squads: c.squads.map(s => s.id), heroes: [h.id] }); setup.fx = false; setup.cmdAI = [true, true]; setup.skipDeploy = true;
  const G = createBattle(setup); let n = 0; while (!G.over && n++ < 20 * 60 * 21) step(G);
  const res = result(G), u = res.units.find(q => q.ref === h.id)!; u.kia = true; u.destroyed = true;
  const aces = c.heroes.length, fallen = c.memorial.length, rep = applyResult(c, m, res);
  if (c.heroes.some(q => q.id === h.id) || c.heroes.length !== aces - 1 || c.memorial.length <= fallen || !c.memorial.some(l => l.startsWith(name))) throw new Error(`a killed ace should leave the roster and be remembered: aces ${aces} → ${c.heroes.length}, memorial ${fallen} → ${c.memorial.length}, still there ${c.heroes.some(q => q.id === h.id)}`);
  if (rep.units!.find(r => r.name === name)?.out !== 'kia') throw new Error('the debrief should show the ace as killed in action');
  parse(JSON.stringify(c));
  console.log(`killed ace: ${name} removed, ${c.heroes.length} aces left, memorial ${c.memorial.length}`);
}

/* ---------- a shield has its own strength; a guard takes the shots meant for the unit it covers; Careful squads are called back under cover ---------- */
{
  const c = newCampaign('Guard', 0, 4141, true), h = c.heroes[0]; h.suit.parts.bp = 'shd';
  const sq = (side: number, v: VarKey, n = 5): SquadDef => ({ ref: `${side}${v}`, name: `${v}${side}`, variant: v, suits: n, rank: 1, ai: true, aggr: 1 });
  const mk = (guard: boolean) => {
    const G = createBattle({ seed: 77, terrain: { hills: [], forests: [], water: [], blds: [] }, type: 'skirmish', armies: [{ ship: false, squads: [sq(0, 'T')], heroes: [{ ...heroDef(h), ai: false }] }, { ship: false, squads: [sq(1, 'A'), sq(1, 'A')], heroes: [] }], cmdAI: [false, false], skipDeploy: true });
    const ward = G.U.find(u => u.side === 0 && u.type === 'sq')!, ace = G.U.find(u => u.type === 'hero')!, foes = G.U.filter(u => u.side === 1 && u.type === 'sq');
    G.stance[0] = 'hold'; G.stance[1] = 'hold'; ward.ai = false;
    Object.assign(ward, { x: 300, y: 300, tx: 300, ty: 300, ax: 300, ay: 300 }); Object.assign(ace, { x: 280, y: 380, tx: 280, ty: 380, ax: 280, ay: 380 });
    foes.forEach((f, i) => Object.assign(f, { x: 372, y: 285 + i * 30, tx: 372, ty: 285 + i * 30, ax: 372, ay: 285 + i * 30 }));
    if (guard) orderGuard(G, [ace], ward);
    for (let i = 0; i < 20 * 12; i++) step(G);
    return { ward: ward.suits.reduce((a, s) => a + Math.max(0, s.hp), 0), shield: ace.shieldMax - ace.shieldHp, max: ace.shieldMax, between: ace.x > ward.x && ace.x < 372, drew: ace.rec.guarded ?? 0 };
  };
  const alone = mk(false), covered = mk(true);
  if (covered.max !== RULES.shieldHp) throw new Error('a suit with a Heavy shield should start with a full shield');
  if (!covered.between || !(covered.shield > 20)) throw new Error(`a guard should stand between its ward and the enemy and take fire on the shield: between ${covered.between}, shield took ${covered.shield.toFixed(0)}`);
  if (!(covered.ward > alone.ward)) throw new Error(`a guarded squad should end with more health than an unguarded one: ${covered.ward.toFixed(0)} vs ${alone.ward.toFixed(0)}`);
  console.log(`guard: squad health after 12 s under fire ${alone.ward.toFixed(0)} alone, ${covered.ward.toFixed(0)} with a guard; the shield took ${covered.shield.toFixed(0)} of ${covered.max}; fire drawn from the ward ${covered.drew.toFixed(0)}`);
  if (!(covered.drew >= RULES.guardFeat) || alone.drew) throw new Error(`twelve seconds of guarding under fire from two squads should earn the guard's deed: drew ${covered.drew.toFixed(0)}`);
}

/* ---------- support squads earn experience by jamming and blinding as well as repairing; basic kit is always in the shop ---------- */
{
  const sq = (side: number, v: VarKey, i: number): SquadDef => ({ ref: `${side}${v}${i}`, name: `${v}${side}${i}`, variant: v, suits: 5, rank: 1, ai: true, aggr: 1 });
  let jams = 0, xp = 0, slowed = 0, blind = 0, jammed = 0, own = 0, n = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const G = createBattle({ seed: seed * 7919, terrain: genTerrain(seed * 7919), type: 'skirmish', armies: [{ ship: true, squads: [sq(0, 'A', 0), sq(0, 'M', 1), sq(0, 'T', 2)], heroes: [] }, { ship: true, squads: [sq(1, 'A', 0), sq(1, 'M', 1), sq(1, 'S', 2)], heroes: [] }], cmdAI: [true, true], skipDeploy: true });
    let k = 0; const T = G.U.find(u => u.role === 'support')!;
    while (!G.over && k++ < 20 * 90) { step(G); for (const u of G.U) { if (u.side === 1 && u.slowT > 5.9) slowed++; if (u.side === 1 && u.jamT > 3.9) jammed++; if (u.side === 1 && u.headT > 5.9 && u.headT <= 6) blind++; if (u.side === 0 && u !== T && u.headT > 2.9 && u.headT <= 3) own++; } }
    jams += T.rec.jams || 0; xp += T.rec.assistXP; n++;
  }
  if (!jams || !slowed || !(xp / n > 20)) throw new Error(`a support squad should land jams and earn experience from them: ${jams} landed, ${slowed} slows, ${(xp / n).toFixed(0)} XP a battle`);
  const c = newCampaign('Shop', 0, 5150); genBoard(c);
  for (const id of ['bp_thr', 'bp_mis', 'bp_shd', 'bp_rep', 'spare']) if (!c.shop.some(q => q.id === id)) throw new Error(`the shop should always stock ${id}`);
  if (c.shop.length !== 10) throw new Error('the shop should hold five basics and five other items');
  console.log(`support: ${(jams / n).toFixed(1)} effects landed and ${(xp / n).toFixed(0)} XP per battle from support work (legs ${slowed}, weapon ${jammed}, blinded ${blind}, own units caught in a flash ${own}, over ${n} battles); shop stocks ${c.shop.length} items`);
}

/* ---------- lock-on weapons share a salvo between several targets; locks come from Reaction and the frame; drones are late, power-hungry kit ---------- */
{
  const c = newCampaign('Lock', 0, 3131, true), h = c.heroes[0];
  const sq = (side: number, v: VarKey, i: number): SquadDef => ({ ref: `${side}${v}${i}`, name: `${v}${side}${i}`, variant: v, suits: 5, rank: 1, ai: true, aggr: 1 });
  const fight = (lineage: 'general' | 'multilock', w1: string, re: number) => {
    h.suit.lineage = lineage; h.suit.gen = 1; Object.assign(h.suit.parts, { w1, w2: 'saber', bp: '', gen: 1 }); h.pilot.stats.re = re; h.pilot.stats.pi = 8;
    const G = createBattle({ seed: 91, terrain: { hills: [], forests: [], water: [], blds: [] }, type: 'skirmish', armies: [{ ship: false, squads: [], heroes: [{ ...heroDef(h), ai: false }] }, { ship: false, squads: [0, 1, 2, 3, 4, 5].map(i => sq(1, 'A', i)), heroes: [] }], cmdAI: [false, false], skipDeploy: true });
    const ace = G.U.find(u => u.type === 'hero')!, foes = G.U.filter(u => u.side === 1 && u.type === 'sq'); G.stance[1] = 'hold';
    Object.assign(ace, { x: 300, y: 300, tx: 300, ty: 300 }); foes.forEach((f, i) => Object.assign(f, { x: 360 + (i % 2) * 14, y: 240 + i * 24, tx: 360 + (i % 2) * 14, ty: 240 + i * 24, ax: 360, ay: 240 + i * 24 }));
    let most = 0, f0 = ace.focus, low = ace.focus; for (let i = 0; i < 20 * 10; i++) { step(G); if (G.t - ace.lockT < 0.06) most = Math.max(most, ace.locked.length); low = Math.min(low, ace.focus); }
    return { locks: suitLocks(h.pilot, h.suit), most, hit: foes.filter(f => f.lastHit.has(ace.id)).length, spent: f0 - low };
  };
  const rifle = fight('general', 'rifle', 7), gen = fight('general', 'mlr', 7), ml = fight('multilock', 'mlr', 7), slow = fight('multilock', 'mlr', 3);
  if (rifle.locks !== 0 || gen.locks !== 4 || ml.locks !== 6 || slow.locks !== 4) throw new Error(`locks should be half of Reaction rounded up, +2 on a Multi-lock frame, 0 without a lock-on weapon: ${[rifle.locks, gen.locks, ml.locks, slow.locks]}`);
  if (!(gen.hit >= 3) || !(ml.hit > gen.hit) || !(rifle.hit <= 2)) throw new Error(`a lock-on weapon should hit several targets at once, more on a Multi-lock frame: rifle ${rifle.hit}, launcher ${gen.hit}, Multi-lock ${ml.hit}`);
  if (gen.most > 4 || ml.most > 6 || !(gen.spent > 0)) throw new Error(`locks are capped and cost Focus: held ${gen.most} and ${ml.most}, Focus spent ${gen.spent}`);
  Object.assign(h.suit.parts, { w1: 'rifle', w2: 'saber', bp: 'drn', gen: 1 }); const weak = suitSpec(h.pilot, h.suit).ok; h.suit.parts.gen = 2; const strong = suitSpec(h.pilot, h.suit).ok;
  if (weak || !strong) throw new Error('a drone rack with a normal loadout should need more than a Mk I generator');
  const early = newCampaign('Lock', 0, 3132); genBoard(early); const late: typeof early = JSON.parse(JSON.stringify(early)); late.week = 10; late.board = []; genBoard(late);
  if (early.shop.some(q => q.id === 'bp_drn') || !late.shop.some(q => q.id === 'bp_drn')) throw new Error('the drone rack should be on sale from week 10 only');
  const pr = { dmg: { melee: 0, rifle: 300, sniper: 0, artillery: 500 }, flank: 0, total: 800, dodged: 0, shotAt: 0, taken: 0, weak: 0, hits: 10, battles: 3, lowHp: 0, heroKills: 0, lock: 400 };
  if (lineageOf(pr) !== 'multilock' || lineageOf({ ...pr, lock: 0 }) === 'multilock') throw new Error('a pilot who does much of the damage with lock-on weapons should be offered the Multi-lock frame');
  console.log(`lock-on: locks ${gen.locks} on a general frame and ${ml.locks} on a Multi-lock frame at Reaction 7; squads hit in 10 s: rifle ${rifle.hit}, launcher ${gen.hit}, Multi-lock launcher ${ml.hit}; Focus spent ${gen.spent.toFixed(0)}; drone rack needs a Mk II generator and is sold from week 10`);
}

/* ---------- the faction's war budget pays the squads' own wages; commanders and aces stay the player's cost ---------- */
{
  const c = newCampaign('Budget', 0, 6060, true), ids = c.heroes.map(h => h.id), w = weeklyCost(c, ids);
  const squads = c.squads.reduce((n, s) => n + Math.round((ECON.squadWage[s.rank] * s.suits) / 5), 0), cmd = c.squads.filter(s => s.elite).length * ECON.eliteWage, aces = c.heroes.reduce((n, h) => n + ECON.heroWage[h.pilot.rank], 0);
  if (w.budget !== squads || w.wages !== squads + cmd || w.aces !== aces || !(aces > 0) || weeklyCost(c).aces !== 0) throw new Error(`the war budget should equal the squads' own wages, and aces should be counted only when they fly: budget ${w.budget}, squads ${squads}, wages ${w.wages}, aces ${w.aces}`);
  // aces are paid by the mission: a week at the base costs commanders and upkeep only; a week in which they fly adds their pay
  const before = c.funds; endWeek(c); const rest = before - c.funds, mid = c.funds; endWeek(c, undefined, ids); const flew = mid - c.funds;
  if (rest !== cmd + ECON.upkeep || flew !== cmd + aces + ECON.upkeep) throw new Error(`a week at the base should cost commanders and upkeep (${cmd + ECON.upkeep}), a week flying should add the aces (${aces}): paid ${rest} and ${flew}`);
  // Headquarters sets how many aces fly in one mission, not how many you keep
  c.hq = 1; const extra = newHero(c, 'Lena Holt', 4, { re: 7, pi: 6, sh: 8, me: 4, en: 6, co: 3 }, 'general', '#0ff', false); c.heroes.push(extra); genBoard(c);
  const m = c.board.find(x => x.type !== 'scrap')!, setup = buildSetup(c, m, { squads: c.squads.map(s => s.id), heroes: c.heroes.map(h => h.id) });
  if (setup.armies[0].heroes.length !== 1) throw new Error(`Headquarters level 1 should let one ace fly, however many are kept: ${setup.armies[0].heroes.length}`);
  c.pending.push({ squadId: c.squads[0].id, name: 'Rook Vance', path: 'ace', lineage: 'general' }); c.funds = 50000;
  if (promote(c, c.pending[0], 'new') || c.heroes.length !== 3) throw new Error('a promotion should not be refused for lack of Headquarters places');
  // an injured pilot, and a destroyed suit, really miss the next mission
  const setup2 = buildSetup(c, m, { squads: c.squads.map(s => s.id), heroes: [c.heroes[0].id] }); setup2.fx = false; setup2.skipDeploy = true;
  const res = result(createBattle(setup2)); res.outcome = 'lose'; const hu = res.units.find(x => x.ref === c.heroes[0].id)!; Object.assign(hu, { destroyed: true, injured: true }); hu.rec.part = true;
  const hurt = c.heroes[0]; applyResult(c, m, res);
  if (heroReady(hurt) || hurt.pilot.injured !== 1 || hurt.suit.repair !== 1) throw new Error(`an injured ace with a destroyed suit should miss the next mission: injured ${hurt.pilot.injured}, repair ${hurt.suit.repair}`);
  endWeek(c); if (!heroReady(hurt)) throw new Error('and should be back the week after');
  console.log(`war budget: wages ${w.wages} of which the faction pays ${w.budget}; a week at the base cost the player ${rest}, a week with the aces flying ${flew}; Headquarters level 1 flies 1 ace of ${c.heroes.length} kept; an injured ace missed one mission`);
}

/* ---------- capture missions: the army goes for two points in two groups, and repair, sniper and artillery squads stay behind the point ---------- */
{
  const sq = (side: number, v: VarKey, i: number): SquadDef => ({ ref: `${side}${v}${i}`, name: `${v}${side}${i}`, variant: v, suits: 5, rank: 1, ai: true, aggr: 1 });
  const army = (side: number): ArmyDef => ({ ship: true, squads: (['A', 'A', 'M', 'H', 'A', 'M', 'S', 'T', 'B', 'T'] as VarKey[]).map((v, i) => sq(side, v, i)), heroes: [] });
  const pts: [number, number][] = [[480, 300], [480, 120], [480, 480]];
  const G = createBattle({ seed: 2025, terrain: { hills: [], forests: [], water: [], blds: [] }, type: 'capture', cps: pts, armies: [army(0), army(1)], cmdAI: [true, true], skipDeploy: true });
  for (let i = 0; i < 20 * 9; i++) step(G);
  const mine = G.U.filter(u => u.side === 0 && u.type === 'sq'), near = (u: { tx: number; ty: number }) => pts.map(p => Math.hypot(u.tx - p[0], u.ty - p[1])), goals = new Set<number>();
  for (const u of mine) { const d = near(u), k = d.indexOf(Math.min(...d)); goals.add(k); const rear = u.role === 'support' || u.role === 'sniper' || u.role === 'artillery'; if (rear && u.role !== 'support' && !(u.tx < pts[k][0] - 20)) throw new Error(`${u.role} squads should set up behind the capture point, not on it: heading for x ${u.tx.toFixed(0)}`); }
  if (goals.size !== 2 || !goals.has(0)) throw new Error(`the army should go for the middle point and one flank point, got points ${[...goals]}`);
  console.log(`capture plan: ${mine.length} squads heading for ${goals.size} of 3 points (the middle and one flank); sniper and artillery squads set up behind them`);
}

/* ---------- spoils: broken enemy squads surrender their suits at a win; a crippled mothership is a prize; captured suits can be sold, kept or studied ---------- */
{
  const c0 = newCampaign('Spoils', 0, 7272); genBoard(c0);
  const m = c0.board.find(x => x.diff === 1 && x.type !== 'scrap')!, setup = buildSetup(c0, m, { squads: c0.squads.map(s => s.id), heroes: [] }); setup.fx = false; setup.cmdAI = [true, true]; setup.skipDeploy = true; for (const s of setup.armies[0].squads) s.ai = true;
  const G = createBattle(setup); let n = 0; while (!G.over && n++ < 20 * 60 * 21) step(G);
  const base = result(G), foes = base.units.filter(u => u.side === 1 && u.type === 'sq');
  const play = (edit: (r: typeof base) => void) => { const c: typeof c0 = JSON.parse(JSON.stringify(c0)), r: typeof base = JSON.parse(JSON.stringify(base)); edit(r); const funds = c.funds, rep = applyResult(c, c.board.find(x => x.id === m.id)!, r); return { c, rep, held: Object.values(c.captured ?? {}).reduce((a, b) => a + b, 0), funds }; };
  const set = (r: typeof base, i: number, o: Partial<typeof foes[number]>) => Object.assign(r.units.filter(u => u.side === 1 && u.type === 'sq')[i], o);
  const stage = (r: typeof base) => { r.outcome = 'win'; r.swept = false; r.shipLost = [false, false]; r.shipHp = [1, 1]; for (const u of r.units) if (u.side === 1 && u.type === 'sq') Object.assign(u, { suits: 0, gone: false, fled: false, morale: 90 }); };
  const broke = play(r => { stage(r); set(r, 0, { suits: 3, fled: true }); set(r, 1, { suits: 2, fled: true, gone: true }); set(r, 2, { suits: 4, morale: 30 }); });
  if (broke.held !== 3 || broke.rep.captured !== 3) throw new Error(`only a broken squad still on the field should surrender while the enemy ship stands: ${broke.held}`);
  const sunk = play(r => { stage(r); r.shipLost = [false, true]; r.shipHp = [1, 0]; set(r, 2, { suits: 4, morale: 30, gen: 2 }); set(r, 3, { suits: 5, morale: 80 }); });
  if (sunk.held !== 9) throw new Error(`when the mothership falls, every enemy squad still on the field should surrender: ${sunk.held}`);
  const lost = play(r => { stage(r); r.outcome = 'lose'; set(r, 0, { suits: 3, fled: true }); });
  if (lost.held !== 0) throw new Error('nothing is captured in a lost battle');
  const full = ECON.shipPrize[m.diff], sold = (x: ReturnType<typeof play>) => x.rep.money.find(q => q[0] === 'Captured mothership, sold')?.[1] ?? 0;
  const prize = play(r => { stage(r); r.swept = true; r.shipHp = [1, 1]; }), hurt = play(r => { stage(r); r.swept = true; r.shipHp = [1, 0.5]; }), noPrize = play(r => { stage(r); r.swept = false; r.shipHp = [1, 0.3]; });
  if (sold(prize) !== full || sold(hurt) !== full / 2 || sold(noPrize) !== 0 || sold(sunk) !== 0) throw new Error(`with every enemy suit down the mothership should be sold for its strength left; with squads still fighting, or the ship destroyed, nothing: ${sold(prize)} ${sold(hurt)} ${sold(noPrize)} ${sold(sunk)}`);
  const c = sunk.c, k = Object.keys(c.captured!).find(q => q.endsWith(':2'))!, v = k.split(':')[0] as VarKey;
  if (studyBlock(c, k) || c.gens[v] !== 1) throw new Error('the lab should accept captured Gen 2 suits of a type still on Gen 1');
  studyCaptured(c, k); if (c.gens[v] !== 1 || c.study![k] !== 4) throw new Error('four suits should not be enough for the lab');
  c.captured![k] = 3; studyCaptured(c, k); if ((c.gens[v] as number) !== 2 || c.captured![k] !== 2 || c.study![k]) throw new Error(`the fifth suit should move the squads up a generation and leave the rest: gen ${c.gens[v] as number}, left ${c.captured![k]}`);
  const before = c.funds, spare = c.inv.spare ?? 0; sellCaptured(c, k); if (c.funds !== before + 2 * capValue(k) || c.captured![k]) throw new Error('selling should pay the listed price for each suit');
  c.captured!['A:1'] = 3; spareCaptured(c, 'A:1'); if ((c.inv.spare ?? 0) !== spare + 3) throw new Error('keeping captured suits should add one spare part each');
  parse(JSON.stringify(c));
  console.log(`spoils: 3 suits from a broken squad, 9 when the mothership fell with two squads still fighting, 0 in a defeat; a surrendered mothership sold for ${full} whole and ${full / 2} at half strength; lab copied Gen 2 after ${ECON.capStudy} suits; a captured Gen 2 suit sells for ${capValue(k)}`);
}

/* ---------- avenger: someone close to a killed enemy ace may take the field, stronger and with a grudge against the killer ---------- */
{
  const c = newCampaign('Avenge', 0, 4141), r = new RNG(99);
  const stats = { re: 7, pi: 6, sh: 8, me: 4, en: 6, co: 3 }, dead = newHero(c, 'Vex Kessler', 4, stats, 'general', '#f00', true), killer = newHero(c, 'Kai Morrow', 4, stats, 'general', '#0f0', false);
  c.rivals.push(dead); c.heroes.push(killer);
  const sum6 = (s: typeof stats) => Object.values(s).reduce((a, b) => a + Math.floor(b), 0);
  let fam = 0;
  for (let i = 0; i < 30; i++) {
    const a = avenger(c, dead, killer, r);
    if (sum6(a.pilot.stats as typeof stats) !== sum6(stats) + ECON.avengeGain) throw new Error(`an avenger should be ${ECON.avengeGain} stat points better than the ace who died: ${sum6(a.pilot.stats as typeof stats)} vs ${sum6(stats)}`);
    if (a.pilot.rank < dead.pilot.rank || a.suit.lineage !== dead.suit.lineage || !a.rival) throw new Error('an avenger should match the dead ace in rank and frame');
    if (!a.pilot.scars.some(x => x.k === 'grudge' && x.vs === killer.id)) throw new Error('an avenger should hold a grudge against the ace who made the kill');
    if (!RELATIONS.includes(a.avenges!.rel) || a.avenges!.name !== 'Vex Kessler' || a.avenges!.by !== 'Kai Morrow' || a.pilot.name === 'Vex Kessler') throw new Error('an avenger should record who they avenge and carry a name of their own');
    if (a.avenges!.rel === 'brother' || a.avenges!.rel === 'sister') { fam++; if (!a.pilot.name.endsWith(' Kessler')) throw new Error(`family should share the surname: ${a.pilot.name}`); }
  }
  const lone = avenger(c, dead, undefined, r); if (lone.pilot.scars.length || lone.avenges!.by) throw new Error('with no ace to blame there should be no grudge');
  // how often it happens, through the real after-battle code: kill the only enemy ace 200 times
  const hit = [0, 0];
  for (const best of [0, 1]) for (let i = 0; i < 200; i++) {
    const c2 = newCampaign('Av', 0, 5000 + i), top = newHero(c2, 'Vex Kessler', 4, stats, 'general', '#f00', true); c2.rivals.push(top);
    if (!best) { const other = newHero(c2, 'Rook Holt', 5, stats, 'general', '#00f', true); c2.rivals.push(other); }
    genBoard(c2); const m = c2.board.find(x => x.type !== 'scrap')!; m.rivals = [top.id];
    const setup = buildSetup(c2, m, { squads: c2.squads.map(s => s.id), heroes: [] }); setup.fx = false; setup.skipDeploy = true; const G = createBattle(setup), res = result(G);
    res.outcome = 'win'; const u = res.units.find(x => x.ref === top.id)!; Object.assign(u, { kia: true, destroyed: true });
    const before = c2.rivals.length; applyResult(c2, m, res); if (c2.rivals.length > before && c2.rivals.some(q => q.avenges)) hit[best]++;
  }
  if (hit[1] < 110 || hit[1] > 170 || hit[0] < 35 || hit[0] > 85) throw new Error(`avenger chance off: best ace ${hit[1]} of 200, lesser ace ${hit[0]} of 200`);
  console.log(`avenger: +${ECON.avengeGain} stat points, same rank and frame, grudge against the killer; family shares the surname (${fam} of 30); appeared after ${hit[1]} of 200 kills of the best enemy ace and ${hit[0]} of 200 kills of a lesser one`);
}

/* ---------- deeds: a free stat point every time, for ace kills, near-death, kill milestones, a comrade's death, guarding ---------- */
{
  const c = newCampaign('Deeds', 0, 6161), stats = { re: 7, pi: 6, sh: 8, me: 4, en: 6, co: 3 };
  const me = newHero(c, 'Kai Morrow', 4, stats, 'general', '#0f0', false), mate = newHero(c, 'Lena Holt', 4, stats, 'general', '#0ff', false), foe = newHero(c, 'Vex Kessler', 4, stats, 'general', '#f00', true);
  c.heroes.push(me, mate); c.rivals.push(foe); genBoard(c);
  const m = c.board.find(x => x.type !== 'scrap')!; m.rivals = [foe.id];
  const setup = buildSetup(c, m, { squads: c.squads.map(s => s.id), heroes: [me.id, mate.id] }); setup.fx = false; setup.skipDeploy = true;
  const res = result(createBattle(setup)); res.outcome = 'win';
  const U = (id: string) => res.units.find(x => x.ref === id)!;
  const text = (f: [string, number][]) => f.map(q => q.join(':')).join(' ');
  const u = U(me.id); u.rec.part = true; u.rec.heroKills = [foe.id]; u.rec.minHp = 0.1; u.rec.kills[1] = 30; u.rec.guarded = RULES.guardFeat + 100;
  if (text(featsOf(u, 20, 50, 1)) !== 'acekill:1 brink:1 kills:2 awaken:1 shield:1') throw new Error(`deeds not counted as expected: ${text(featsOf(u, 20, 50, 1))}`);
  if (featsOf({ ...u, kia: true }, 20, 50, 1).length) throw new Error('a dead pilot earns nothing');
  u.rec.minHp = 1; u.rec.guarded = 0; if (text(featsOf({ ...u, destroyed: true }, 0, 0, 0)) !== 'acekill:1 brink:1') throw new Error('being shot down and living should count as back from the brink');
  // through the real after-battle code: Kai shoots down the enemy ace at 10% health with 30 kills while Lena is killed
  u.rec.minHp = 0.1; Object.assign(U(mate.id), { kia: true, destroyed: true }); U(mate.id).rec.part = true; Object.assign(U(foe.id), { destroyed: true }); U(foe.id).rec.part = true; U(foe.id).rec.minHp = 0;
  const pts = me.pilot.points, fs = Object.values(foe.pilot.stats).reduce((a, b) => a + Math.floor(b), 0);
  const rep = applyResult(c, m, res), got = me.pilot.points - pts;
  if (got < 6 || me.pilot.feats?.acekill !== 1 || me.pilot.feats?.brink !== 1 || me.pilot.feats?.kills !== RULES.killFeats.filter(k => k <= 30).length || me.pilot.feats?.awaken !== 1) throw new Error(`Kai should hold four deeds and their points: +${got}, ${JSON.stringify(me.pilot.feats)}`);
  if (c.heroes.includes(mate)) throw new Error('the killed ace should be gone');
  if (foe.pilot.feats?.brink !== 1 || Object.values(foe.pilot.stats).reduce((a, b) => a + Math.floor(b), 0) <= fs) throw new Error('an enemy ace shot down alive should also grow from it');
  for (let i = 0; i < 3; i++) { const r2 = JSON.parse(JSON.stringify(res)); r2.units = r2.units.filter((x: { ref: string }) => x.ref !== mate.id); const cc = JSON.parse(JSON.stringify(c)); const h2 = cc.heroes[0], p0 = h2.pilot.points; applyResult(cc, cc.board.find((x: { id: string }) => x.id === m.id) ?? m, r2); if (h2.pilot.points - p0 < 2) throw new Error('deeds should stack: the same deed in a later battle pays again'); }
  parse(JSON.stringify(c));
  console.log(`deeds: one battle gave Kai +${got} free points (${Object.entries(me.pilot.feats!).map(q => q.join(' ')).join(', ')}); the enemy ace who ejected also gained a point; ${rep.sections.length} report sections`);
}

/* ---------- kin of ordinary pilots: now and then one trains as an enemy ace, or asks to join you ---------- */
{
  let ace = 0, joined = 0, training = 0; const N = 400;
  for (let i = 0; i < N; i++) {
    const c = newCampaign('Kin', 0, 8000 + i); genBoard(c);
    const m = c.board.find(x => x.type !== 'scrap')!, setup = buildSetup(c, m, { squads: c.squads.map(s => s.id), heroes: [] }); setup.fx = false; setup.skipDeploy = true;
    const res = result(createBattle(setup)); res.outcome = 'win'; res.units.find(x => x.side === 0 && x.type === 'sq')!.rec.kills[1] = 50;
    applyResult(c, m, res);
    const k = c.rivals.find(h => h.avenges?.unit); if (k) { ace++; if (k.pilot.injured === ECON.kinWeeks && !heroReady(k)) training++; if (k.avenges!.name || !KIN.includes(k.avenges!.rel)) throw new Error('a relative of an ordinary pilot should name the relation and the squad type, not a pilot'); }
    const j = c.pending.find(p => p.join);
    if (j) {
      joined++; const squads = c.squads.filter(s => s.elite).length, funds = c.funds;
      if (i % 2) { if (promote(c, j, 'elite') || c.squads.filter(s => s.elite).length !== squads + 1 || !c.squads.some(s => s.elite?.name === j.name)) throw new Error('a newcomer should be able to take command of a squad'); }
      else { c.funds = 50000; if (promote(c, j, 'new') || !c.heroes.some(h => h.pilot.name === j.name && h.history.length === 1)) throw new Error(`a newcomer should be able to take a custom suit (funds ${funds})`); }
      if (c.pending.includes(j)) throw new Error('the offer should be closed once decided');
    }
  }
  if (ace + joined < N * 0.09 || ace + joined > N * 0.22 || joined < 5 || joined > ace || training !== ace) throw new Error(`kin events off: ${ace} enemy aces (${training} in training), ${joined} joiners in ${N}`);
  console.log(`kin: after ${N} won battles with 50 enemy suits destroyed, ${ace} relatives began training as enemy aces (ready after ${ECON.kinWeeks} weeks) and ${joined} asked to join`);
}

/* ---------- the third force: breaks into a battle, fights both sides and is fought by both, leaves when badly hurt; the two armies still decide the battle ---------- */
{
  const hit = [0, 0], by = [0, 0]; let arrived = 0, left = 0, decided = 0, kills = 0; const N = 12;
  for (let i = 1; i <= N; i++) {
    const seed = i * 7919, c = newCampaign('Third', 0, seed, true), r = new RNG(seed), tf = thirdAce(c, r);
    const army = (side: number): ArmyDef => ({ ship: true, squads: (['M', 'A', 'H', 'A', 'M', 'S', 'T', 'B'] as VarKey[]).map((v, j): SquadDef => ({ ref: `${side}-${j}`, name: v, variant: v, suits: 5, rank: 1, ai: true, aggr: 1 })), heroes: [] });
    const G = createBattle({ seed, terrain: genTerrain(seed), type: 'skirmish', armies: [army(0), army(1)], cmdAI: [true, true], skipDeploy: true, events: [{ t: 30, side: 2, edge: i % 2 ? 'top' : 'bottom', army: { ship: false, squads: [], heroes: [heroDef(tf)] }, msg: 'third' }] });
    let n = 0, u3 = undefined as undefined | typeof G.U[number];
    while (!G.over && n++ < 20 * 60 * 21) {
      step(G); u3 ??= G.U.find(u => u.side === 2);
      if (u3) for (const o of G.U) { if (o.side !== 2 && o.lastHit.has(u3.id)) hit[o.side] = 1; if (o.side !== 2 && u3.lastHit.has(o.id)) by[o.side] = 1; }
    }
    if (G.t < 30 && u3) throw new Error('the third force should not be on the field before its time');
    if (u3) { arrived++; if (u3.gone && !u3.dead) left++; kills += u3.rec.kills.reduce((a, b) => a + b, 0); }
    const res = result(G); if (res.outcome === 'win' || res.outcome === 'lose') decided++;
    if (u3 && res.units.find(x => x.ref === tf.id)?.side !== 2) throw new Error('the third force should be reported as its own side');
  }
  if (arrived < N - 2 || !hit[0] || !hit[1] || !by[0] || !by[1] || decided !== N || kills < arrived) throw new Error(`third force: arrived ${arrived} of ${N}, hit sides ${hit}, was hit by sides ${by}, battles decided ${decided}, kills ${kills}`);
  // in the campaign: it appears in its week, is announced on contracts, never flies for the enemy army, and the after-battle code takes it
  const c = newCampaign('Third2', 0, 777); c.rep = 12; let seen = 0, slots = 0, bad = 0; // a good win record, so the board carries the bigger contracts
  for (let w = 0; w < 16; w++) {
    endWeek(c);
    const tf = c.rivals.filter(h => h.third);
    if (c.week < ECON.thirdWeek && tf.length) throw new Error('the third force should not exist before its week');
    if (c.week >= ECON.thirdWeek && tf.length < ECON.thirdStart) throw new Error(`the third force should appear in week ${ECON.thirdWeek}: ${tf.length} aces in week ${c.week}`);
    for (const m of c.board) { if (m.third?.length) { seen++; slots += m.third.length; if (m.type === 'hunt' || m.type === 'scrap' && false) bad++; } if (m.rivals.some(id => c.rivals.find(h => h.id === id)?.third)) bad++; }
  }
  if (!seen || bad) throw new Error(`third-force contracts: announced on ${seen}, wrongly placed ${bad}`);
  const m = c.board.find(x => x.third?.length) ?? (() => { const x = c.board.find(q => q.type !== 'scrap')!; x.third = [c.rivals.find(h => h.third)!.id]; return x; })();
  const setup = buildSetup(c, m, { squads: c.squads.map(s => s.id), heroes: [] }); setup.fx = false; setup.cmdAI = [true, true]; setup.skipDeploy = true; for (const s of setup.armies[0].squads) s.ai = true;
  if (!setup.events?.some(e => e.side === 2 && e.army.heroes.length === m.third!.length)) throw new Error('a contract with third-force activity should bring it into the battle');
  const G = createBattle(setup); let n = 0; while (!G.over && n++ < 20 * 60 * 21) step(G);
  const res = result(G), was = c.rivals.find(h => h.id === m.third![0])!, came = res.units.some(u => u.side === 2);
  applyResult(c, m, res); parse(JSON.stringify(c));
  if (came && !was.scouted) throw new Error('a third-force ace met in battle should be known afterwards');
  const sp = suitSpec(was.pilot, was.suit); if (!sp.ok || sp.deficit || was.pilot.rank !== 5 || was.suit.gen !== 3) throw new Error('a third-force ace should be a Legend in a working Gen 3 suit');
  console.log(`third force: arrived in ${arrived} of ${N} even battles, fought both sides and was fought by both, ${(kills / arrived).toFixed(1)} kills each, left hurt in ${left}; all ${decided} battles still decided between the two armies | campaign: appears in week ${ECON.thirdWeek} with ${ECON.thirdStart} aces, announced on ${seen} contracts in 16 weeks`);
}

/* ---------- a story told by the missions: the main character, the war record and what it changes ---------- */
{
  const stats = { re: 7, pi: 6, sh: 8, me: 4, en: 6, co: 3 };
  const mk = (seed: number) => { const c = newCampaign('Story', 0, seed), me = newHero(c, 'Kai Morrow', 4, stats, 'general', '#0f0', false), foe = newHero(c, 'Vex Kessler', 4, stats, 'general', '#f00', true); c.heroes.push(me); c.rivals.push(foe); c.hq = 2; genBoard(c); return { c, me, foe }; };
  // the main character: one ace, once; an ace like any other, with the war record weighing on them only in the final battle
  const { c, me, foe } = mk(9191);
  if (setLead(c, me) || c.lead?.id !== me.id || !setLead(c, me)) throw new Error('one main character can be named, once');
  const ordinary = c.board.find(x => x.type !== 'scrap')!, od = buildSetup(c, ordinary, { squads: [], heroes: [me.id] }).armies[0].heroes[0];
  const last: Mission = { ...ordinary, type: 'story', story: ECON.storyWeeks.length, final: true };
  if (od.fate || od.evade || lastStory(ordinary) || !lastStory(last)) throw new Error('an ordinary contract should treat the main character like any ace');
  // the war record: a battle with many kills and a dead enemy ace adds Blood; captures and an ace let go add Mercy
  const m = c.board.find(x => x.type !== 'scrap')!; m.rivals = [foe.id];
  const setup = buildSetup(c, m, { squads: c.squads.map(s => s.id), heroes: [me.id] }); setup.fx = false; setup.skipDeploy = true;
  const base = result(createBattle(setup)); base.outcome = 'win';
  const play = (edit: (r: typeof base) => void) => { const cc: typeof c = JSON.parse(JSON.stringify(c)), r: typeof base = JSON.parse(JSON.stringify(base)); edit(r); const rep = applyResult(cc, cc.board.find(x => x.id === m.id)!, r); return { cc, rep, war: rep.sections.find(s => s.h === 'War record')?.lines ?? [] }; };
  const U = (r: typeof base, id: string) => r.units.find(x => x.ref === id)!;
  const bloody = play(r => { r.units.find(x => x.side === 0 && x.type === 'sq')!.rec.kills[1] = 40; Object.assign(U(r, foe.id), { kia: true, destroyed: true, downBy: 0 }); });
  if (bloody.cc.record!.blood !== 7 || bloody.cc.record!.mercy !== 0 || !bloody.war.some(l => l.startsWith('Blood +7'))) throw new Error(`40 suits destroyed and an ace killed should be 7 Blood: ${JSON.stringify(bloody.cc.record)} ${bloody.war}`);
  const third = play(r => { Object.assign(U(r, foe.id), { kia: true, destroyed: true, downBy: 2 }); });
  if (third.cc.record!.blood !== 0) throw new Error('an enemy ace killed by the third force is not on your record');
  const kind = play(r => { r.shipLost = [false, true]; r.shipHp = [1, 0]; for (const u of r.units) if (u.side === 1 && u.type === 'sq') Object.assign(u, { suits: 0, gone: false, fled: false }); Object.assign(r.units.filter(u => u.side === 1 && u.type === 'sq')[0], { suits: 4 }); r.duels.push({ win: me.id, lose: foe.id, method: 'rifle', kind: 'drove' }); });
  if (kind.cc.record!.mercy !== 6 || !kind.war.some(l => l.startsWith('Mercy +6'))) throw new Error(`4 suits captured and an ace let go should be 6 Mercy: ${JSON.stringify(kind.cc.record)} ${kind.war}`);
  // what the record changes
  const cb: typeof c = JSON.parse(JSON.stringify(c)); cb.record = { blood: 50, mercy: 0, met: 0, hunted: 2 };
  const cm: typeof c = JSON.parse(JSON.stringify(c)); cm.record = { blood: 0, mercy: 25, met: 0, hunted: 0 };
  const fb = recordEffects(cb), fm = recordEffects(cm), f0 = recordEffects(c);
  if (fb.lean !== 'blood' || fm.lean !== 'mercy' || f0.lean !== 'even' || !(fb.avenge > 0.1) || !(fb.kin > 1.4) || !(fm.join > 0.15) || fb.third !== 1.5 || f0.avenge || f0.join) throw new Error(`the record should lean and change the odds: ${JSON.stringify([fb, fm, f0])}`);
  const st: Mission = { ...m, type: 'story', story: 1 };
  if (new Set([storyNote(cb, st), storyNote(cm, st), storyNote(c, st)]).size !== 3 || storyNote(c, m)) throw new Error('a story contract should read differently for a Blood, a Mercy and an undecided record, and ordinary contracts carry no story text');
  // how often relatives ask to join, through the real after-battle code, on a Mercy record against a plain one
  const joins = (rec: { blood: number; mercy: number }) => { let j = 0, a = 0; for (let i = 0; i < 300; i++) { const c2 = newCampaign('J', 0, 12000 + i); c2.record = { ...rec, met: 0, hunted: 0 }; genBoard(c2); const m2 = c2.board.find(x => x.type !== 'scrap')!, s2 = buildSetup(c2, m2, { squads: c2.squads.map(s => s.id), heroes: [] }); s2.fx = false; s2.skipDeploy = true; const r2 = result(createBattle(s2)); r2.outcome = 'win'; r2.units.find(x => x.side === 0 && x.type === 'sq')!.rec.kills[1] = 50; applyResult(c2, m2, r2); if (c2.pending.some(p => p.join)) j++; if (c2.rivals.some(h => h.avenges?.unit)) a++; } return [j, a]; };
  const plain = joins({ blood: 0, mercy: 0 }), merciful = joins({ blood: 0, mercy: 50 }), bloodied = joins({ blood: 100, mercy: 0 });
  if (!(merciful[0] > plain[0] * 1.5) || !(bloodied[1] > plain[1] * 1.4)) throw new Error(`Mercy should bring more people over and Blood more avenging relatives: plain ${plain}, mercy ${merciful}, blood ${bloodied}`);
  parse(JSON.stringify(bloody.cc));
  console.log(`story: Blood +7 and Mercy +6 recorded; in 300 battles each, relatives asking to join / becoming enemy aces: plain record ${plain.join(' / ')}, Mercy record ${merciful.join(' / ')}, Blood record ${bloodied.join(' / ')}`);
}

/* ---------- flagship (Gen 3) suits: no limit on how many; the blueprint and the price are what stand in the way ---------- */
{
  const c = newCampaign('Flag', 0, 3131), st = { re: 8, pi: 9, sh: 8, me: 5, en: 7, co: 3 };
  const hs = ['Garrick Quinn', 'Wren Rourke', 'Wren Brandt', 'Oren Tanaka'].map((n, i) => newHero(c, n, 5, st, i === 2 ? 'raider' : 'marksman', '#fff', false)); c.heroes.push(...hs);
  hs[0].suit.gen = 3; hs[1].suit.gen = 3; hs[2].suit.gen = 2; c.blueprints = ['marksman']; c.funds = ECON.gen3 - 1;
  if (!buildGen3(c, hs[2], 'marksman')) throw new Error('a flagship should not be built without the money');
  c.funds = ECON.gen3 * 2;
  if (!buildGen3(c, hs[2], 'raider')) throw new Error('a flagship needs the blueprint for that frame');
  if (buildGen3(c, hs[2], 'marksman') || hs[2].suit.pending?.gen !== 3) throw new Error('with two flagships already, a third should be built when the blueprint is owned and the money is there');
  if (buildGen3(c, hs[3], 'marksman') || c.funds !== 0) throw new Error('and a fourth');
  for (let w = 0; w < ECON.gen3Weeks; w++) endWeek(c);
  if (c.heroes.filter(h => h.suit.gen === 3).length !== 4) throw new Error('all four should be flagship suits once built');
  console.log(`flagships: third and fourth Gen 3 suits built for ${ECON.gen3} each with the blueprint owned; refused without the blueprint or the money`);
}

/* ---------- the main character's life: from squad pilot to Ace, friends, what a loss does to each nature, and how the story ends ---------- */
{
  const stats = { re: 7, pi: 6, sh: 8, me: 4, en: 6, co: 3 };
  const mk = (nature: 'fire' | 'ice' | 'heart', talent: string) => { const c = newCampaign('Life', 0, 5151); newLead(c, 'Setsuna Vale', 'S', nature, talent, undefined, 2); c.hq = 4; genBoard(c); return c; };
  const fly = (c: Campaign, heroes: string[], edit?: (r: BattleResult) => void, out: BattleResult['outcome'] = 'win', mm?: Mission) => {
    const m = mm ?? c.board.find(x => x.type !== 'scrap')!, setup = buildSetup(c, m, { squads: c.squads.map(s => s.id), heroes }); setup.fx = false; setup.skipDeploy = true;
    const r = result(createBattle(setup)); r.outcome = out; for (const u of r.units) u.rec.part = true; edit?.(r); return applyResult(c, m, r);
  };
  const lines = (c: Campaign) => c.lead!.story!.map(e => e.t);
  // a recruit in the squad they chose, and the squad's Road to Ace is theirs
  const c = mk('fire', 'born'), sq = c.squads.find(s => s.id === c.lead!.squad)!;
  if (sq.variant !== 'S' || c.lead!.id || !lines(c)[0].startsWith('Joined') || !disband(c, sq.id) || !c.squads.includes(sq)) throw new Error('the main character should start as a pilot in the chosen squad, and that squad cannot be disbanded');
  const plain = newCampaign('Life', 0, 5151), quick = mk('fire', 'quick'); genBoard(plain);
  fly(plain, []); fly(quick, []);
  const g0 = plain.squads.find(s => s.variant === 'S')!.starXP, g1 = quick.squads.find(s => s.id === quick.lead!.squad)!.starXP;
  if (!(g0 > 0) || Math.abs(g1 / g0 - ECON.quick) > 0.01) throw new Error(`a Quick study should earn Road to Ace progress a quarter faster: ${g0.toFixed(1)} against ${g1.toFixed(1)}`);
  sq.starXP = 2000; sq.starKill = 100; fly(c, []);
  const offer = c.pending.find(p => p.lead);
  if (!offer || offer.name !== 'Setsuna Vale' || promote(c, offer, 'elite') === '' || promote(c, offer, 'stay') !== '' || !c.pending.includes(offer)) throw new Error('the main character should be offered a custom suit, nothing else, and the offer should wait');
  c.funds = 50000; if (promote(c, offer, 'new')) throw new Error('the main character should take the custom suit');
  const me = c.heroes.find(h => h.id === c.lead!.id)!;
  if (!me || me.pilot.name !== 'Setsuna Vale' || c.lead!.squad || !lines(c).some(l => l.startsWith('Earned a custom suit'))) throw new Error('promotion should make the main character an Ace and write it down');
  const baseAce = newHero(c, 'x', 4, { ...me.pilot.stats }, me.suit.lineage, '#000', false); void baseAce;
  // friends: three missions together; then the friend is killed by an enemy ace, and a hot-blooded pilot answers with rage and a grudge
  const mate = newHero(c, 'Lena Holt', 4, stats, 'general', '#0ff', false), foe = newHero(c, 'Vex Kessler', 4, stats, 'general', '#f00', true); c.heroes.push(mate); c.rivals.push(foe);
  for (let i = 0; i < 3; i++) fly(c, [me.id, mate.id]);
  if (!lines(c).includes('Became friends with Lena Holt') || c.lead!.bonds![mate.id].n !== 3) throw new Error(`three missions together should make a friend: ${JSON.stringify(c.lead!.bonds)}`);
  fly(c, [me.id, mate.id], r => { Object.assign(r.units.find(u => u.ref === mate.id)!, { kia: true, destroyed: true }); r.duels.push({ win: foe.id, lose: mate.id, method: 'rifle', kind: 'destroyed' }); r.shipLost = [true, false]; }, 'lose');
  if (!lines(c).includes('Their friend Lena Holt was killed by Vex Kessler') || !lines(c).includes('The mothership was destroyed under them') || c.lead!.mood?.k !== 'rage' || !c.lead!.bonds![mate.id].lost) throw new Error(`a friend's death and a lost ship should be written down and felt: ${lines(c).slice(-5)}`);
  if (!me.pilot.scars.some(s => s.k === 'grudge' && s.vs === foe.id)) throw new Error('a hot-blooded main character should hold a grudge against the ace who killed their friend');
  c.lead!.type = 2; // a Natural (the default type) is never pulled down by a mood
  const m1 = c.board.find(x => x.type !== 'scrap')!, raged = buildSetup(c, m1, { squads: [], heroes: [me.id] }).armies[0].heroes[0], calm = heroDef(me);
  if (raged.spec.attMod !== calm.spec.attMod + 2 || raged.spec.defMod !== calm.spec.defMod - 1 ) throw new Error('rage should be carried into the next battle as +2 attack and -1 defence');
  // the feeling passes after two missions flown
  me.pilot.injured = 0; me.suit.repair = 0; fly(c, [me.id]); me.pilot.injured = 0; me.suit.repair = 0; fly(c, [me.id]);
  if (c.lead!.mood) throw new Error('a feeling should pass after two missions');
  // other natures: the same loss gives a cold pilot resolve and a gentle one grief; an Iron heart is not slowed by grief; Easy company makes friends twice as fast
  const feels = (nature: 'fire' | 'ice' | 'heart', talent: string) => {
    const c2 = mk(nature, talent), s2 = c2.squads.find(s => s.id === c2.lead!.squad)!; s2.starXP = 2000; fly(c2, []); c2.funds = 50000; promote(c2, c2.pending.find(p => p.lead)!, 'new');
    const me2 = c2.heroes[0], m2 = newHero(c2, 'Lena Holt', 4, stats, 'general', '#0ff', false); c2.heroes.push(m2);
    let n = 0; while (!(c2.lead!.bonds![m2.id]?.n >= 3)) { fly(c2, [me2.id, m2.id]); n++; }
    fly(c2, [me2.id, m2.id], r => Object.assign(r.units.find(u => u.ref === m2.id)!, { kia: true, destroyed: true }));
    return { c2, n, mood: c2.lead!.mood?.k, mods: leadMods(c2), story: lines(c2) };
  };
  const cold = feels('ice', 'born'), kind = feels('heart', 'iron'), social = feels('heart', 'company');
  if (cold.mood !== 'resolve' || kind.mood !== 'grief' || cold.story === kind.story || kind.mods.att !== 0 || social.mods.att !== -1 || cold.n !== 3 || social.n !== 2) throw new Error(`natures and talents: cold ${cold.mood}, gentle ${kind.mood} ${JSON.stringify(kind.mods)}, friends after ${cold.n} and ${social.n} missions`);
  // twenty talents, and each new one changes the rule it names
  if (TALENT_KEYS.length !== 40 || Object.keys(TALENTS).some(k => !TALENTS[k].n || !TALENTS[k].d) || new Set(Object.keys(TALENTS).map(k => TALENTS[k].n)).size !== 52) throw new Error('there should be forty talents and twelve fused ones, each with its own name and description');
  const ace = (talent: string) => { const c2 = mk('ice', talent), s2 = c2.squads.find(s => s.id === c2.lead!.squad)!; s2.starXP = 2000; fly(c2, []); c2.funds = 50000; promote(c2, c2.pending.find(p => p.lead)!, 'new'); const me2 = c2.heroes.find(h => h.id === c2.lead!.id)!; me2.pilot.injured = 0; me2.suit.repair = 0; return { c2, me: me2 }; };
  const eq = (a: { att: number; def: number }, att: number, def: number) => a.att === att && a.def === def;
  if (mk('ice', 'rich').funds - mk('ice', 'star').funds !== RICH) throw new Error('a Rich family should start the army with more funds');
  const base = ace('star'), duel = ace('duelist'), gifted = ace('gifted'), glass = ace('glass'), blaze = ace('blaze');
  if (duel.me.pilot.stats.me !== Math.min(10, base.me.pilot.stats.me + 2) || gifted.me.pilot.points !== base.me.pilot.points + 2) throw new Error(`a Duelist should get Melee +2 and a Gifted pilot two free points on becoming an Ace: ${duel.me.pilot.stats.me} ${gifted.me.pilot.points}`);
  if (!eq(leadMods(base.c2, [base.me.id]), 0, 0) || !eq(leadMods(glass.c2, [glass.me.id]), 1, -1) || !eq(leadMods(blaze.c2, [blaze.me.id]), 2, 0)) throw new Error('All or nothing should give +1 attack and -1 defence, Burning bright +2 attack');
  const fate0 = leadFate(glass.c2); if (leadFate(base.c2) !== fate0 + 2 || leadFate(blaze.c2) !== fate0 - 3) throw new Error(`a Lucky star should lean the last battle towards living and Burning bright against: ${fate0} ${leadFate(base.c2)} ${leadFate(blaze.c2)}`);
  // friends: a Wingmate fights better beside one, a Lone wolf makes none and fights better alone
  const wing = ace('wing'), lone = ace('loner');
  for (const x of [wing, lone]) { const mate2 = newHero(x.c2, 'Lena Holt', 4, stats, 'general', '#0ff', false); x.c2.heroes.push(mate2); for (let i = 0; i < 3; i++) { fly(x.c2, [x.me.id, mate2.id]); x.me.pilot.injured = 0; x.me.suit.repair = 0; mate2.pilot.injured = 0; mate2.suit.repair = 0; } }
  const wm = wing.c2.heroes[1].id, lm = lone.c2.heroes[1].id, wb = wing.c2.board.find(x => x.type !== 'scrap')!;
  if (!eq(leadMods(wing.c2, [wing.me.id, wm]), 1, 1) || !eq(leadMods(wing.c2, [wing.me.id]), 0, 0)) throw new Error('a Wingmate should get +1 attack and defence only when a friend flies with them');
  if (buildSetup(wing.c2, wb, { squads: [], heroes: [wing.me.id, wm] }).armies[0].heroes.find(h => h.ref === wing.me.id)!.spec.attMod !== heroDef(wing.me).spec.attMod + 1) throw new Error('the Wingmate bonus should reach the battle');
  if (Object.keys(lone.c2.lead!.bonds!).length || lines(lone.c2).some(l => l.startsWith('Became friends')) || !eq(leadMods(lone.c2, [lone.me.id]), 1, 1) || !eq(leadMods(lone.c2, [lone.me.id, lm]), 0, 0)) throw new Error('a Lone wolf should make no friends and fight better with no other ace beside them');
  // feelings: a Berserker's rage is wilder, a Long memory holds a feeling for four missions
  const wild = feels('fire', 'berserk'), long = feels('ice', 'memory');
  if (wild.mood !== 'rage' || !eq(wild.mods, 3, -2) || long.c2.lead!.mood?.left !== 4 || cold.c2.lead!.mood?.left !== 2) throw new Error(`a Berserker's rage should be +3 and -2, and a Long memory should hold a feeling for four missions: ${JSON.stringify(wild.mods)} ${long.c2.lead!.mood?.left}`);
  // deeds, injuries, repairs and pay
  const hunt = ace('hunter'), tough = ace('tough'), light = ace('light'), vol = ace('volunteer'), plain2 = ace('star');
  const down = (x: { c2: Campaign; me: typeof me }, edit: (u: BattleResult['units'][number]) => void) => { const f0 = x.c2.funds, p0 = x.me.pilot.points; fly(x.c2, [x.me.id], r => edit(r.units.find(u => u.ref === x.me.id)!)); return { funds: x.c2.funds - f0, points: x.me.pilot.points - p0 }; };
  for (const x of [hunt, plain2]) { const foe2 = newHero(x.c2, 'Vex Kessler', 4, stats, 'general', '#f00', true); x.c2.rivals.push(foe2); }
  const kill = (x: typeof hunt) => down(x, u => { u.rec.heroKills = [x.c2.rivals[x.c2.rivals.length - 1].id]; }).points;
  const hp = kill(hunt), pp = kill(plain2);
  if (hp !== pp + 1) throw new Error(`an Ace hunter should get two stat points for an enemy ace shot down, not one: ${hp} against ${pp}`);
  down(tough, u => { u.injured = true; }); down(base, u => { u.injured = true; });
  if (tough.me.pilot.injured !== 0 || !(base.me.pilot.injured > 0)) throw new Error(`a main character who is Hard to hurt should never miss a mission to an injury: ${tough.me.pilot.injured} ${base.me.pilot.injured}`);
  const lf = down(light, u => { u.destroyed = true; }).funds, gf = down(glass, u => { u.destroyed = true; }).funds;
  if (!(lf > gf)) throw new Error(`a Light touch should halve what their suit costs to repair: ${lf} against ${gf}`);
  if (aceWage(vol.me, vol.c2) !== Math.round(ECON.heroWage[vol.me.pilot.rank] / 2) || weeklyCost(vol.c2, [vol.me.id]).aces !== aceWage(vol.me, vol.c2) || aceWage(blaze.me, blaze.c2) !== ECON.heroWage[blaze.me.pilot.rank]) throw new Error('a Volunteer should fly for half pay');
  console.log(`talents: ${TALENT_KEYS.length} in all; Rich family +${RICH}; Duelist Melee ${base.me.pilot.stats.me} to ${duel.me.pilot.stats.me}; Gifted +2 points; Burning bright attack +2, last battle ${leadFate(blaze.c2) - fate0}; Lucky star +${leadFate(base.c2) - fate0}; Wingmate +1/+1 with a friend; Lone wolf no friends, +1/+1 alone; Berserker rage +${wild.mods.att}/${wild.mods.def}; Long memory ${long.c2.lead!.mood?.left} missions; Ace hunter ${hp} points for an ace against ${pp}; Light touch kept ${lf - gf} more after a destroyed suit; Volunteer paid ${aceWage(vol.me, vol.c2)}`);
  // still a squad pilot when the squad is wiped out in a battle that is won: the only one to walk away
  const w = mk('heart', 'survivor'); fly(w, [], r => Object.assign(r.units.find(u => u.ref === w.lead!.squad)!, { suits: 0 }), 'win');
  if (!lines(w).some(l => l.includes('was the only one to walk away')) || w.lead!.mood?.k !== 'grief' || w.lead!.n!.lost !== 1) throw new Error('a main character whose squad is wiped out should walk away and carry it');
  // endings: killed in the final battle, or the war decided; the record leans on the roll to live there
  const last: Mission = { ...c.board.find(x => x.type !== 'scrap')!, id: 'last', type: 'story', story: ECON.storyWeeks.length, final: true }; c.board.push(last);
  c.record = { blood: 60, mercy: 0, met: 0, hunted: 0 }; const doomed = buildSetup(c, last, { squads: [], heroes: [me.id] }).armies[0].heroes[0];
  c.record = { blood: 0, mercy: 30, met: 0, hunted: 0 }; const blessed = buildSetup(c, last, { squads: [], heroes: [me.id] }).armies[0].heroes[0];
  if (!(doomed.fate! < -2) || !(blessed.fate! > 2)) throw new Error(`in the last story contract Blood should weigh against the main character's life and Mercy for it: ${doomed.fate} ${blessed.fate}`);
  me.pilot.injured = 0; me.suit.repair = 0;
  fly(c, [me.id], r => Object.assign(r.units.find(u => u.ref === me.id)!, { kia: true, destroyed: true }), 'lose', last);
  if (c.lead!.end?.how !== 'died' || !c.lead!.fell || c.heroes.includes(me) || !lines(c).slice(-2).includes('Killed in action in the final battle') || !lifeTitle(c)) throw new Error(`death in the final battle should end the story: ${JSON.stringify(c.lead!.end)} ${lines(c).slice(-2)}`);
  const n = lines(c).length; fly(c, []); if (lines(c).length !== n) throw new Error('nothing more is written once the story is over');
  const lost = mk('ice', 'born'); lost.over = 'lost'; endWeek(lost); if (lost.lead!.end?.how !== 'lost' || lifeTitle(lost) !== 'The Rank and File') throw new Error('a lost war should end the story of a pilot who never left the squad');
  parse(JSON.stringify(c)); parse(JSON.stringify(w));
  console.log(`life: squad pilot to Ace by promotion (Quick study ×${(g1 / g0).toFixed(2)}); friends after 3 missions (2 with Easy company); a friend's death gave rage, resolve or grief by nature; ${lines(c).length} lines in the story of a pilot who died on the last line, filed as "${lifeTitle(c)}"`);
}

/* ---------- a life as a run: contract rewards, several talents with levels, a wingmate who learns one, the final battle, a successor ---------- */
{
  const stats = { re: 7, pi: 7, sh: 7, me: 6, en: 6, co: 4 };
  const start = (seed: number, talent = 'eye') => { const c = newCampaign('Run', 0, seed); newLead(c, 'Neil Varga', 'S', 'ice', talent); c.rep = 8; genBoard(c); return c; };
  const fly = (c: Campaign, m: Mission, out: BattleResult['outcome'] = 'win', heroes: string[] = []) => { const setup = buildSetup(c, m, { squads: c.squads.map(q => q.id), heroes }); setup.fx = false; setup.skipDeploy = true; const r = result(createBattle(setup)); r.outcome = out; for (const u of r.units) u.rec.part = true; return applyResult(c, m, r); };
  const plain = (c: Campaign) => c.board.find(m => m.type !== 'scrap' && m.type !== 'story' && m.type !== 'hunt' )!;
  // every contract shows its reward, worth more at more stars; a talent is always on offer while the main character lives
  const kinds: Record<string, number> = { funds: 0, part: 0, talent: 0 };
  for (let i = 0; i < 40; i++) {
    const c = start(8000 + i); c.week = 12; genBoard(c);
    for (const m of c.board) { if (m.type === 'scrap') { if (m.loot) throw new Error('a salvage run should carry no reward'); continue; } if (!m.loot || m.loot.tier !== lootTier(m)) throw new Error(`every contract should show a reward that follows its stars: ${JSON.stringify(m.loot)} at ${m.diff}`); kinds[m.loot.k]++; }
    if (!c.board.some(m => m.loot?.k === 'talent')) throw new Error('there should always be a talent to go for');
  }
  if (!kinds.funds || !kinds.part || lootTier({ diff: 1 } as Mission) !== 0 || lootTier({ diff: 3 } as Mission) !== 1 || lootTier({ diff: 5 } as Mission) !== 2) throw new Error(`rewards should come as funds, parts and talents: ${JSON.stringify(kinds)}`);
  const none = newCampaign('NoLead', 0, 8100); none.rep = 8; genBoard(none); if (none.board.some(m => m.loot?.k === 'talent')) throw new Error('without a main character no contract should offer a talent');
  // winning pays the reward; losing does not
  const c = start(8200);
  let m = plain(c); m.loot = { k: 'funds', tier: 1 }; let rep = fly(c, m);
  if (!rep.money.some(x => x[0] === 'Contract reward' && x[1] === ECON.lootFunds[1])) throw new Error('a funds reward should be paid on a win');
  m = plain(c); m.loot = { k: 'funds', tier: 1 }; rep = fly(c, m, 'lose'); if (rep.money.some(x => x[0] === 'Contract reward')) throw new Error('a lost contract should pay no reward');
  m = plain(c); m.loot = { k: 'part', tier: 2 }; rep = fly(c, m); if (rep.sections.find(x => x.h === 'Reward')?.lines.length !== 2) throw new Error('a legendary parts reward should be two Mk III parts');
  m = plain(c); m.loot = { k: 'talent', tier: 0 }; fly(c, m);
  const offer = c.picks?.[0]; if (!offer || offer.kind !== 'talent' || offer.keys.length !== 3 || offer.keys.some(k => TALENTS[k].r > 0)) throw new Error(`a common talent reward should offer three common talents: ${JSON.stringify(c.picks)}`);
  const firstNew = offer.keys.find(k => k !== 'eye')!; if (!gainTalent(c, firstNew) || gift(c, firstNew) !== 1 || !c.lead!.story!.some(e => e.t.startsWith('Found a new talent'))) throw new Error('a chosen talent should be held and written into the story');
  // levels: the same talent again raises it, up to its highest; what it promises arrives with the suit
  const lv = start(8300); gainTalent(lv, 'eye'); gainTalent(lv, 'eye'); if (gift(lv, 'eye') !== 3 || gainTalent(lv, 'eye')) throw new Error('a talent should stop at level 3');
  const ace = (cc: Campaign) => { const sq = cc.squads.find(q => q.id === cc.lead!.squad)!; sq.starXP = 2000; fly(cc, plain(cc)); cc.funds = 80000; promote(cc, cc.pending.find(p => p.lead)!, 'new'); return cc.heroes.find(h => h.id === cc.lead!.id)!; };
  const one = start(8300), h1 = ace(one), h3 = ace(lv);
  if (h3.pilot.stats.sh !== Math.min(10, h1.pilot.stats.sh + 2)) throw new Error(`Sharp eye at level 3 should give Shooting +4 against +2 at level 1: ${h1.pilot.stats.sh} ${h3.pilot.stats.sh}`);
  const me0 = h1.pilot.stats.me; gainTalent(one, 'duelist'); if (h1.pilot.stats.me !== Math.min(10, me0 + 2)) throw new Error('a talent gained as an Ace should count at once');
  gainTalent(one, 'glass'); gainTalent(one, 'glass'); if (leadMods(one, [h1.id]).att !== 2 || leadMods(one, [h1.id]).def !== -1) throw new Error('All or nothing at level 2 should be +2 attack and -1 defence');
  // six at most: after that only the ones held are offered
  // fusion: two talents at their highest level become one stronger talent and free a place
  { const fz = start(8350), hz = ace(fz), sh0 = hz.pilot.stats.sh, me0f = hz.pilot.stats.me;
    for (let i = 0; i < 3; i++) { gainTalent(fz, 'eye'); gainTalent(fz, 'duelist'); }
    const tl = fz.lead!.talents!; if (!tl.allround || tl.eye || tl.duelist) throw new Error(`Sharp eye 3 and Duelist 3 should fuse into All-round ace: ${JSON.stringify(tl)}`);
    if (!fz.fused?.includes('allround') || !fz.fuseNew?.includes('allround') || !fz.lead!.story!.some(e => e.t.startsWith('New fused talent'))) throw new Error('a fusion should be recorded and written into the story');
    if (hz.pilot.stats.sh < Math.min(10, sh0 + 1) || hz.pilot.stats.me < Math.min(10, me0f + 1)) throw new Error(`the fused talent should be stronger than the two: ${sh0}->${hz.pilot.stats.sh} ${me0f}->${hz.pilot.stats.me}`);
    for (let i = 0; i < 40; i++) { const o = talentOffer(fz, 2, new RNG(i)); if (o.includes('eye') || o.includes('duelist') || o.some(k => TALENTS[k].from)) throw new Error('neither the parts of a held fused talent nor fused talents themselves should be offered'); }
    const kid = inherit({ allround: 1, star: 2 }, new RNG(9)); if (kid.eye !== 1 || kid.duelist !== 1 || kid.allround) throw new Error(`a successor should get a fused talent back as its two parts at level 1: ${JSON.stringify(kid)}`);
    if (FUSED.length !== 12 || (TALENT_KEYS.length as number) !== 40) throw new Error(`there should be 40 talents to find and 12 fused ones: ${TALENT_KEYS.length} ${FUSED.length}`);
    for (const k of FUSED) for (const q of TALENTS[k].from!) if (!TALENT_KEYS.includes(q)) throw new Error(`${k} is made from ${q}, which is not a talent`);
  }
  // battle talents: carried into the battle and felt there
  { const bt = start(8360), hb = ace(bt); for (const k of ['armour', 'armour', 'armour', 'regen', 'regen', 'regen']) gainTalent(bt, k);
    if (!bt.lead!.talents!.fortress) throw new Error('Thick skin 3 and Field repairs 3 should fuse into Living fortress');
    const bag = talBag(bt, hb); if (bag?.hp !== 0.4 || bag?.regen !== 0.012) throw new Error(`Living fortress should carry +40% health and regain 1.2%: ${JSON.stringify(bag)}`);
    const def = { ...heroDef(hb), ai: true, x: 300, y: 300 }, B0 = createBattle({ seed: 5, terrain: genTerrain(5, false), type: 'assault', armies: [{ ship: false, squads: [], heroes: [def] }, { ship: false, squads: [], heroes: [] }], fx: false, skipDeploy: true, cmdAI: [true, true] }), B1 = createBattle({ seed: 5, terrain: genTerrain(5, false), type: 'assault', armies: [{ ship: false, squads: [], heroes: [{ ...def, tal: bag }] }, { ship: false, squads: [], heroes: [] }], fx: false, skipDeploy: true, cmdAI: [true, true] });
    const u0 = B0.U.find(u => u.type === 'hero')!, u1 = B1.U.find(u => u.type === 'hero')!; if (Math.abs(u1.max / u0.max - 1.4) > 0.01) throw new Error(`Living fortress should give 40% more suit health: ${u0.max} ${u1.max}`);
    const lt = start(8370); ace(lt); gainTalent(lt, 'leader'); gainTalent(lt, 'leader'); gainTalent(lt, 'leader'); if (leadLend(lt) !== 2) throw new Error('Born leader 3 should lend +2 attack to the other aces');
  }
  for (const k of ['tough', 'light', 'memory', 'star']) gainTalent(one, k);
  if (Object.keys(one.lead!.talents!).length !== TALENT_CAP || gainTalent(one, 'born')) throw new Error(`a main character should hold ${TALENT_CAP} talents at most`);
  for (let i = 0; i < 30; i++) if (talentOffer(one, 2, new RNG(900 + i)).some(k => !gift(one, k))) throw new Error('with six talents held, only levels of those should be offered');
  let legend = 0; for (let i = 0; i < 60; i++) { const fresh = start(8400); if (talentOffer(fresh, 0, new RNG(i)).some(k => TALENTS[k].r > 0)) throw new Error('a common reward should never offer a rare talent'); if (talentOffer(fresh, 2, new RNG(i)).some(k => TALENTS[k].r === 2)) legend++; }
  if (!(legend > 20)) throw new Error(`a legendary reward should usually offer a legendary talent: ${legend} of 60`);
  // the closest wingmate can learn one talent, at level 1
  const mate = newHero(one, 'Lena Holt', 4, { ...stats }, 'general', '#0ff', false); one.heroes.push(mate); one.hq = 4;
  for (let i = 0; i < 8; i++) { h1.pilot.injured = 0; h1.suit.repair = 0; mate.pilot.injured = 0; mate.suit.repair = 0; fly(one, plain(one), 'win', [h1.id, mate.id]); }
  const tp = one.picks?.find(p => p.kind === 'teach'); if (!tp || tp.kind !== 'teach' || tp.hero !== mate.id || !tp.keys.includes('glass') || tp.keys.includes('star') || tp.keys.includes('memory')) throw new Error(`a closest wingmate should be offered the talents that can be taught: ${JSON.stringify(one.picks)}`);
  const sh0 = mate.pilot.stats.sh; if (teach(one, mate, 'eye') || mate.learned !== 'eye' || mate.pilot.stats.sh !== Math.min(10, sh0 + 2) || !teach(one, mate, 'glass')) throw new Error('a wingmate should learn one talent, once');
  const mate2 = newHero(one, 'Ira Song', 4, { ...stats }, 'general', '#0f0', false); one.heroes.push(mate2); mate2.learned = 'glass';
  if (aceMods(one, mate2).att !== 1 || aceMods(one, mate2).def !== -1 || giftOf(one, mate2, 'glass') !== 1 || giftOf(one, mate, 'glass') !== 0) throw new Error('a taught talent should work for the wingmate at level 1');
  // a successor: every talent passed on, about half of them as another of the same family, all at level 1
  let changed = 0, total = 0; const held = { eye: 3, glass: 2, company: 1, tough: 1, wing: 2 };
  for (let i = 0; i < 200; i++) { const got = inherit(held, new RNG(3000 + i)), keys = Object.keys(got); total += 5; if (keys.length !== 5 || keys.some(k => got[k] !== 1) || (got.wing && got.loner)) throw new Error(`a successor should get every talent at level 1: ${JSON.stringify(got)}`); const fam = (o: Record<string, number>) => Object.keys(o).map(k => TALENTS[k].g).sort().join(); if (fam(got) !== fam(held)) throw new Error('an inherited talent should come from the same family'); changed += keys.filter(k => !(k in held)).length; }
  if (!(changed / total > 0.3 && changed / total < 0.7)) throw new Error(`about half of the inherited talents should change: ${changed} of ${total}`);
  const rec = lifeRecord(one)!, heirC = newCampaign('Next', 0, 8500); newLead(heirC, 'Lyle Varga', 'A', 'fire', inherit(rec.talents, new RNG(5)), { name: rec.name, life: rec.life });
  if (heirC.lead!.life !== 2 || heirC.lead!.heirOf !== 'Neil Varga' || Object.keys(heirC.lead!.talents!).length !== TALENT_CAP || !heirC.lead!.story![0].t.startsWith('Took up the fight after')) throw new Error('a successor should start a second life with the inherited talents');
  // a run: ten contracts (salvage counts), then one battle that wins the war or loses it
  const f = start(8600); if (f.run!.len !== ECON.runLen || f.run!.done) throw new Error('a run should start with ten contracts to go');
  for (let i = 0; i < ECON.runLen - 1; i++) fly(f, plain(f), i % 3 ? 'win' : 'lose');
  if (f.final || f.over || f.run!.done !== ECON.runLen - 1 || f.run!.won !== 6) throw new Error(`nine contracts in, the final battle should not be there yet: ${JSON.stringify(f.run)}`);
  fly(f, f.board.find(x => x.type === 'scrap')!);
  if (!f.final || f.over || f.board.length !== 1 || !f.board[0].final || f.board[0].loot || !lastStory(f.board[0])) throw new Error(`after the tenth contract only the final battle should be left: ${f.board.map(x => x.name)}`);
  const fl: Campaign = JSON.parse(JSON.stringify(f)); fly(fl, fl.board[0], 'lose');
  if (fl.over !== 'lost' || fl.final || fl.lead!.end?.how !== 'lost') throw new Error('a lost final battle should lose the war and close the story');
  fly(f, f.board[0]); if (f.over !== 'won' || f.lead!.end?.how !== 'won') throw new Error('a won final battle should win the war and close the story');
  const pts = runPoints(f), lostPts = runPoints(fl);
  const ex = (won: number, w: boolean, aces: number) => Math.floor(won / RUN_PTS.every) * RUN_PTS.step + RUN_PTS.reach + (w ? RUN_PTS.win : 0) + Math.min(RUN_PTS.aceMax, aces);
  if (pts.n !== ex(6, true, f.heroes.length) || lostPts.n !== ex(6, false, fl.heroes.length)) throw new Error(`a finished run should pay for contracts won, the final battle and the aces left: ${pts.n} ${lostPts.n}`);
  // killed in an ordinary contract: someone close takes over on the spot, with a version of the talents and the promise of a successor machine
  const d = start(8800); gainTalent(d, 'glass'); const dh = ace(d), dsuit = { lineage: dh.suit.lineage, gen: dh.suit.gen }; dh.pilot.injured = 0; dh.suit.repair = 0;
  { const m2 = plain(d), setup = buildSetup(d, m2, { squads: d.squads.map(q => q.id), heroes: [dh.id] }); setup.fx = false; setup.skipDeploy = true; const r = result(createBattle(setup)); r.outcome = 'lose'; Object.assign(r.units.find(u => u.ref === dh.id)!, { kia: true, destroyed: true }); const rep2 = applyResult(d, m2, r); if (!rep2.sections.some(x => x.h === 'Main character' && x.lines[0].includes('takes up the fight after Neil Varga'))) throw new Error('the debrief should name the successor'); }
  const heirL = d.lead!;
  if (d.over || heirL.end || heirL.name === 'Neil Varga' || heirL.life !== 2 || heirL.heirOf !== 'Neil Varga' || heirL.id || !d.squads.some(q => q.id === heirL.squad) || d.past?.length !== 1 || d.past[0].how !== 'died' || Object.keys(heirL.talents!).length !== 2 || Object.values(heirL.talents!).some(v => v !== 1) || heirL.suit?.lineage !== dsuit.lineage || heirL.suit?.gen !== dsuit.gen) throw new Error(`a successor should take over in the same army: ${JSON.stringify({ ...heirL, story: undefined })}`);
  const hh = ace(d); if (hh.suit.lineage !== dsuit.lineage || hh.suit.gen !== dsuit.gen || d.lead!.suit || !d.lead!.story!.some(e => e.t === 'It is the successor to the machine of Neil Varga')) throw new Error('the successor should earn a machine in the style and generation of the one that was lost');
  // mentor encounter: surviving past protagonist teaches skills up to a level gated by their Command, and teacher+student bond in Swarm
  if (mentorTeachCap(3) !== 1 || mentorTeachCap(5) !== 2 || mentorTeachCap(8) !== 3) throw new Error('mentor teach cap should scale with Command');
  const mLife: Life = { ...rec, id: 'mentor-1', name: 'Ivo Rourke', how: 'won', talents: { eye: 3, glass: 2 }, pilot: { rank: 5, stats: { re: 8, pi: 8, sh: 8, me: 7, en: 8, co: 8 }, lineage: 'general', gen: 2, parts: { head: 2, gen: 2, legs: 2, w1: 'rifle', w1t: 2, w2: 'saber', w2t: 2, bp: 'thr' } } };
  const stC = start(8900, 'company');
  const offersHigh = mentorOffers(stC, mLife);
  if (offersHigh.find(o => o.k === 'eye')?.lv !== 3 || offersHigh.find(o => o.k === 'glass')?.lv !== 2) throw new Error(`high-Command mentor should teach up to Lv3: ${JSON.stringify(offersHigh)}`);
  const lowMentor: Life = { ...mLife, id: 'mentor-low', pilot: { ...mLife.pilot!, stats: { ...mLife.pilot!.stats, co: 3 } } };
  if (mentorOffers(stC, lowMentor).find(o => o.k === 'eye')?.lv !== 1) throw new Error('low-Command mentor should only teach Lv1');
  if (acceptMentor(stC, mLife.id, mLife.name, 8, 'eye', 3) || stC.lead!.talents!.eye !== 3 || stC.lead!.mentor?.name !== 'Ivo Rourke') throw new Error('accepting mentor should grant skill at target level and record teacher');
  const stAce = ace(stC), stRec = lifeRecord(stC)!;
  if (stRec.mentor?.id !== mLife.id) throw new Error('lifeRecord should persist mentor');
  const swBonded = swarmSetup([mLife, stRec], 9001);
  const swTeacher = swBonded.setup.armies[0].heroes.find(h => h.name === 'Ivo Rourke')!;
  const swStudent = swBonded.setup.armies[0].heroes.find(h => h.name === stRec.name)!;
  if (swTeacher.stats.sh !== mLife.pilot!.stats.sh + 1 || swStudent.stats.sh !== stAce.pilot.stats.sh + 1) throw new Error('teacher and student should boost each other in Swarm');
  // a squad pilot dies with a squad wiped out in a battle that is not won
  const sp = start(8900); { const m2 = plain(sp), setup = buildSetup(sp, m2, { squads: sp.squads.map(q => q.id), heroes: [] }); setup.fx = false; setup.skipDeploy = true; const r = result(createBattle(setup)); r.outcome = 'lose'; for (const u of r.units) u.rec.part = true; r.units.find(u => u.ref === sp.lead!.squad)!.suits = 0; applyResult(sp, m2, r); }
  if (sp.lead!.life !== 2 || sp.past?.[0].name !== 'Neil Varga') throw new Error('a squad pilot whose squad is wiped out in a lost battle should die with it');
  // upgrades between runs
  const mc = newCampaign('Meta', 0, 8700, false, { funds: 2, len: 1, gen: 1 });
  if (mc.funds !== ECON.start + 20000 || mc.run!.len !== ECON.runLen + 2 || Object.values(mc.gens).some(g => g !== 2)) throw new Error('War chest, Longer war and Newer suits should shape the start of a campaign');
  const bank = blankMeta(); bank.pts = 5; if (buyMeta(bank, 'funds') || bank.pts !== 3 || bank.up.funds !== 1 || !buyMeta(bank, 'gen') || bank.pts !== 3) throw new Error('an upgrade should cost its price and be refused when it cannot be paid');
  const bornAs = (meta: Record<string, number>) => { const cc = newCampaign('Run', 0, 8300, false, meta); newLead(cc, 'Neil Varga', 'S', 'ice', 'tough'); cc.rep = 8; genBoard(cc); return { cc, h: ace(cc) }; };
  const b0 = bornAs({}), b2 = bornAs({ stat: 2, cap: 2 });
  if ((['re', 'pi', 'sh', 'me', 'en', 'co'] as const).some(k => b2.h.pilot.stats[k] !== b0.h.pilot.stats[k] + 2)) throw new Error(`Bloodline should raise all six stats: ${JSON.stringify(b0.h.pilot.stats)} ${JSON.stringify(b2.h.pilot.stats)}`);
  b0.h.pilot.stats.re = 10; b0.h.pilot.points = 3; b2.h.pilot.stats.re = 10; b2.h.pilot.points = 3;
  if (!spendPoint(b0.h, 're', b0.cc) || spendPoint(b2.h, 're', b2.cc) || spendPoint(b2.h, 're', b2.cc) || !spendPoint(b2.h, 're', b2.cc) || b2.h.pilot.stats.re !== 12) throw new Error('Beyond the limit should let stats pass 10');
  // Untouchable: squads cannot hit the main character while their Focus holds
  const hurt = (meta: Record<string, number>) => { const { cc, h } = bornAs(meta), m2 = plain(cc), setup = buildSetup(cc, m2, { squads: [], heroes: [h.id] }); setup.fx = false; setup.skipDeploy = true; setup.seed = 77; setup.cmdAI = [true, true]; setup.armies[0].heroes[0].ai = true; setup.armies[1].heroes = []; const G = createBattle(setup); for (let n = 0; n < 20 * 45 && !G.over; n++) step(G); const u = G.U.find(q => q.side === 0 && q.type === 'hero')!; return { ev: setup.armies[0].heroes[0].evade, hits: u.rec.shotAt - u.rec.dodged, shot: u.rec.shotAt }; };
  const open0 = hurt({}), closed = hurt({ evade: 3 });
  if (open0.ev || closed.ev !== EVADE[3] || !(open0.hits > 0) || !(closed.hits / closed.shot < (open0.hits / open0.shot) * 0.6)) throw new Error(`Untouchable should make squad fire miss while Focus holds: hit ${open0.hits} of ${open0.shot} without, ${closed.hits} of ${closed.shot} with`);
  parse(JSON.stringify(one)); parse(JSON.stringify(f));
  console.log(`run: rewards on 40 boards funds ${kinds.funds}, parts ${kinds.part}, talents ${kinds.talent}; talents level to 3 and stop at ${TALENT_CAP}; legendary offered in ${legend} of 60 top rewards; wingmate learned Sharp eye; successor changed ${Math.round(100 * changed / total)}% of talents; a run of ${ECON.runLen} contracts then the final battle, worth ${pts.n} points won and ${lostPts.n} lost; successor ${heirL.name} took over with ${Object.keys(heirL.talents!).join(' and ')} and a ${hh.suit.lineage} Gen ${hh.suit.gen} successor machine; Bloodline +2 to every stat; Untouchable: squads hit ${closed.hits} of ${closed.shot} shots against ${open0.hits} of ${open0.shot}`);
}

/* ---------- later generations: unlocked between runs, they carry gear no earlier suit can ---------- */
{
  const st = { re: 9, pi: 10, sh: 8, me: 8, en: 8, co: 4 };
  const mk = (forge: number) => { const c = newCampaign('Gen', 0, 7300, false, { forge }); c.funds = 400000; const sq = c.squads[0]; c.pending.push({ squadId: sq.id, name: 'Kit Arden', path: 'ace', lineage: 'general' }); promote(c, c.pending[0], 'new'); const h = c.heroes[0]; h.pilot.stats = { ...st }; genBoard(c); return { c, h }; };
  const g1 = mk(0), g4 = mk(3), g5 = mk(4);
  if (g1.h.suit.gen !== 1 || g4.h.suit.gen !== 4 || g5.h.suit.gen !== 5 || genCeil(g1.c) !== 3 || genCeil(g4.c) !== 4 || genCeil(g5.c) !== 5) throw new Error(`Machine generation should set the generation custom suits are built in: ${g1.h.suit.gen} ${g4.h.suit.gen} ${g5.h.suit.gen}`);
  const hp = (x: typeof g1) => suitSpec(x.h.pilot, x.h.suit).hp; if (!(hp(g4) > hp(g1) * 1.7) || !(hp(g5) > hp(g4))) throw new Error('later generations should be tougher');
  const shop = (x: typeof g1) => x.c.shop.map(i => i.id);
  if (shop(g1).includes('bp_fng') || !shop(g4).includes('bp_fng') || !shop(g4).includes('bp_grd') || shop(g4).includes('bp_bit') || !shop(g5).includes('bp_bit') || !shop(g5).includes('bp_tal')) throw new Error('the shop should sell later-generation gear only once that generation is unlocked');
  // gear needs its generation; the generator still has to power it
  for (const x of [g1, g4, g5]) { for (const id of ['bp_fng', 'bp_grd', 'bp_bit', 'bp_tal', 'gen3', 'w_claw_2']) x.c.inv[id] = 1; if (setPart(x.c, x.h, 'gen', '3')) throw new Error('a Mk III generator should fit'); }
  if (!setPart(g1.c, g1.h, 'bp', 'fng').includes('Gen 4') || setPart(g4.c, g4.h, 'bp', 'fng') || !setPart(g4.c, g4.h, 'bp', 'bit').includes('Gen 5') || setPart(g5.c, g5.h, 'bp', 'bit')) throw new Error('gear should be refused on a suit of too early a generation, with the reason');
  if (!setPart(g1.c, g1.h, 'w1', 'claw:1') || setPart(g4.c, g4.h, 'w1', 'claw:1') || setPart(g4.c, g4.h, 'w1', 'claw:2')) throw new Error('rending claws should need a Gen 4 suit');
  if (partOptions(g1.c, g1.h, 'w1').some(o => o.v === 'claw:1') || !partOptions(g1.c, g1.h, 'w1').find(o => o.v === 'claw:2')?.label.includes('needs Gen 4') || !partOptions(g4.c, g4.h, 'w1').some(o => o.v === 'claw:1') || !partOptions(g1.c, g1.h, 'bp').find(o => o.v === 'fng')?.label.includes('needs Gen 4')) throw new Error('the Hangar should list later-generation gear only where it can be fitted, or say what it needs');
  const s4 = suitSpec(g4.h.pilot, g4.h.suit), s5 = suitSpec(g5.h.pilot, g5.h.suit);
  if (!s4.ok || !s4.weapons.some(w => w.id === 'fang') || !s5.weapons.some(w => w.id === 'bit')) throw new Error('drone racks should add their remote weapon');
  if (setPart(g5.c, g5.h, 'bp', 'grd') || !suitSpec(g5.h.pilot, g5.h.suit).shield || !suitSpec(g5.h.pilot, g5.h.suit).shieldAll) throw new Error('barrier drones should be a shield on every side');
  // a flagship can be taken a generation further, as far as was unlocked
  const f0 = g4.c.funds; if (!upgradeGen(g4.c, g4.h) || g4.c.funds !== f0) throw new Error('Gen 4 should be the limit when only Gen 4 is unlocked');
  const far = mk(4); far.h.suit.gen = 3; const f1 = far.c.funds;
  if (upgradeGen(far.c, far.h) || far.h.suit.gen !== 4 || far.c.funds !== f1 - ECON.genUp[4] || upgradeGen(far.c, far.h) || (far.h.suit.gen as number) !== 5 || !upgradeGen(far.c, far.h) || !upgradeGen(g1.c, g1.h)) throw new Error('a flagship should be rebuilt one generation at a time, up to the newest unlocked');
  // the barrier takes hits from every side in a real fight
  const m = g5.c.board.find(x => x.type !== 'scrap')!, setup = buildSetup(g5.c, m, { squads: [], heroes: [g5.h.id] }); setup.fx = false; setup.skipDeploy = true; setup.cmdAI = [true, true]; setup.armies[0].heroes[0].ai = true;
  const G = createBattle(setup); for (let n = 0; n < 20 * 40 && !G.over; n++) step(G); const u = G.U.find(q => q.side === 0 && q.type === 'hero')!;
  if (!u.shieldAll || !(u.shieldHp < u.shieldMax)) throw new Error('the barrier should have taken fire');
  parse(JSON.stringify(g5.c));
  console.log(`generations: custom suits built as Gen ${g1.h.suit.gen}, ${g4.h.suit.gen} and ${g5.h.suit.gen} at Machine generation 0, 3 and 4 (health ${hp(g1)}, ${hp(g4)}, ${hp(g5)}); Gen 4 gear refused on Gen 1; flagship rebuilt 3 to 4 for ${ECON.genUp[4]} and 4 to 5 for ${ECON.genUp[5]}; barrier at ${Math.round(u.shieldHp)} of ${u.shieldMax} after 40 s`);
}

/* ---------- war levels: a won war opens a harder one, where the enemy's aces fly later suits with their gear ---------- */
import { GEAR_GEN, WAR } from '../src/core/config';
import { settleRun, warOpens, warText } from '../src/campaign/meta';
import { warKit } from '../src/campaign/state';
import { stars } from '../src/campaign/missions';
{
  const base = newCampaign('War', 0, 9100); if (base.war !== 0 || base.rivals.length || runPoints(base).lines.length !== 4) throw new Error('the ordinary war should start with no enemy aces and no war bonus');
  if (newCampaign('War', 0, 9100, false, {}, 9).war !== WAR.max || newCampaign('War', 0, 9100, false, {}, -2).war !== 0) throw new Error('a war level should stay between 0 and the highest');
  const old = JSON.parse(JSON.stringify(base)); delete old.war; if (parse(JSON.stringify(old))!.war !== 0) throw new Error('an older save should load as the ordinary war');
  const seen: string[] = []; let geared = 0, late = 0;
  for (let L = 1; L <= WAR.max; L++) for (const seed of [9100, 9200, 9300, 9400]) {
    const c = newCampaign('War', 0, seed, false, {}, L);
    if (c.rivals.length !== WAR.aces[L]) throw new Error(`war level ${L} should start with ${WAR.aces[L]} enemy aces, not ${c.rivals.length}`);
    for (const h of [...c.rivals, thirdAce(c, new RNG(seed + L))]) {
      const sp = suitSpec(h.pilot, h.suit), want = h.third ? WAR.thirdGen[L] : WAR.aceGen[L], P = h.suit.parts;
      if (h.suit.gen !== want || P.gen < (h.third ? 3 : WAR.aceParts[L]) || P.w1t < (h.third ? 3 : WAR.aceParts[L])) throw new Error(`war level ${L}: an enemy ace should fly Gen ${want} with that level's parts: ${JSON.stringify(h.suit)}`);
      if (!sp.ok || sp.deficit) throw new Error(`war level ${L}: an enemy ace should be able to carry, power and fly its suit: ${JSON.stringify(h.suit.parts)} weight ${sp.weight}/${sp.wl} energy ${sp.energy}/${sp.budget} deficit ${sp.deficit}`);
      for (const v of [P.bp, P.w1, P.w2]) if ((GEAR_GEN[v] ?? 0) > h.suit.gen) throw new Error(`gear above the suit's generation: ${v} on Gen ${h.suit.gen}`);
      if (h.suit.gen >= 4) { late++; if (GEAR_GEN[P.bp] || P.w1 === 'claw' || P.w2 === 'claw') { geared++; for (const v of [P.bp, P.w1, P.w2]) if (GEAR_GEN[v] && !seen.includes(v)) seen.push(v); } }
    }
  }
  for (const lin of ['general', 'blade', 'marksman', 'raider', 'fortress', 'multilock'] as const) for (let i = 0; i < 12; i++) { const c = newCampaign('War', 0, 9100, false, {}, 5), h = newHero(c, 'Kit Arden', 4, { re: 6, pi: 6, sh: 6, me: 6, en: 6, co: 3 }, lin, '#fff', true); warKit(c, h, new RNG(i * 31 + 7)); const P = h.suit.parts; if (!suitSpec(h.pilot, h.suit).ok || !P.bp || (lin === 'marksman' && P.bp === 'fng')) throw new Error(`a ${lin} ace at war level 5 should get gear that suits it: ${JSON.stringify(P)}`); for (const v of [P.bp, P.w1, P.w2]) if (GEAR_GEN[v] && !seen.includes(v)) seen.push(v); }
  if (!(geared >= late * 0.9) || ['fng', 'grd', 'bit', 'tal', 'claw'].some(k => !seen.includes(k))) throw new Error(`Gen 4 and Gen 5 enemy aces should carry that generation's gear: ${geared} of ${late}, seen ${seen}`);
  // the enemy force: more squads in later suits (never past Gen 3), and the stars show the level
  const b0 = newCampaign('War', 0, 9500), b3 = newCampaign('War', 0, 9500, false, {}, 3); b0.rep = b3.rep = 8; b0.week = b3.week = 2; genBoard(b0); genBoard(b3);
  const count = (c: Campaign) => c.board.reduce((n, m) => n + m.squads.length, 0), gens = (c: Campaign) => c.board.flatMap(m => m.squads.map(q => q.gen ?? 1));
  if (!(count(b3) > count(b0)) || gens(b0).some(g => g !== 1) || gens(b3).some(g => g !== 4)) throw new Error(`a war level should bring more enemy squads in later suits: ${count(b0)} then ${count(b3)}, gens ${[...new Set(gens(b3))]}`);
  const b5 = newCampaign('War', 0, 9500, false, {}, 5); b5.rep = 8; b5.week = 20; genBoard(b5); if (gens(b5).some(g => g > WAR.sqTop[5])) throw new Error(`enemy squads should stop at the war level's top generation`);
  const top = b3.board.find(m => m.diff === 5)!, scrap = b3.board.find(m => m.type === 'scrap')!; if (stars(b3, top) !== 8 || stars(b3, scrap) !== 0 || stars(b0, b0.board.find(m => m.diff === 5)!) !== 5) throw new Error('the stars should be the contract\'s own plus the war level');
  if (!(contractPay(top.type, top.squads) > contractPay(top.type, top.squads.map(q => ({ ...q, gen: 1 }))))) throw new Error('a contract against later suits should pay more');
  // an avenger takes over the dead ace's kit, and does not get the level's stat bonus a second time
  const ac = newCampaign('War', 0, 9100, false, {}, 4), dead = ac.rivals[0], av = avenger(ac, dead, undefined, new RNG(5));
  const sum = (h: typeof dead) => STAT_KEYS.reduce((n, k) => n + Math.floor(h.pilot.stats[k]), 0);
  if (JSON.stringify(av.suit.parts) !== JSON.stringify(dead.suit.parts) || av.suit.gen !== dead.suit.gen || sum(av) > sum(dead) + ECON.avengeGain) throw new Error(`an avenger should inherit the kit and gain only the avenger's points: ${sum(dead)} then ${sum(av)}`);
  // points and what a win opens
  const done = (L: number, over: 'won' | 'lost') => { const c = newCampaign('War', 0, 9600, false, {}, L); c.run!.won = 8; c.over = over; return c; };
  const p0 = runPoints(done(0, 'won')).n, p2 = runPoints(done(2, 'won')).n;
  if (p2 !== p0 + Math.round(p0 * WAR.pts * 2) || warOpens(done(2, 'won')) !== 3 || warOpens(done(2, 'lost')) !== 0 || warOpens(done(WAR.max, 'won')) !== 0) throw new Error(`a war level should pay a share more and a win should open the next: ${p0} ${p2}`);
  const bank = blankMeta(); settleRun(bank, done(0, 'won')); if (bank.pts !== p0 || bank.war !== 1) throw new Error('winning the ordinary war should open war level 1');
  settleRun(bank, done(0, 'won')); settleRun(bank, done(1, 'lost')); if (bank.war !== 1) throw new Error('only a win at the highest open level should open another');
  settleRun(bank, done(1, 'won')); if ((bank.war as number) !== 2) throw new Error('winning war level 1 should open war level 2');
  if (warText(0).length !== 1 || !warText(5).some(t => t.includes('beam drones')) || warText(3).some(t => t.includes('beam drones'))) throw new Error('the description of a war level should follow its settings');
  // a Gen 5 enemy ace with its gear fights
  const fc = newCampaign('War', 0, 9100, false, {}, 5); fc.rep = 8; genBoard(fc); const fm = fc.board.find(m => m.diff === 3)!; fm.rivals = fc.rivals.map(h => h.id); fm.third = undefined;
  const setup = buildSetup(fc, fm, { squads: fc.squads.map(q => q.id), heroes: [] }); setup.fx = false; setup.skipDeploy = true; setup.cmdAI = [true, true];
  const G = createBattle(setup); for (let i = 0; i < 20 * 90 && !G.over; i++) step(G);
  const foes = G.U.filter(u => u.type === 'hero' && u.side === 1), dmg = result(G).units.filter(u => u.type === 'hero' && u.side === 1).reduce((n, u) => n + u.rec.total, 0);
  if (foes.length !== WAR.aces[5] || !(dmg > 0)) throw new Error(`the enemy's aces should take the field and fight: ${foes.length} aces, damage ${dmg}`);
  parse(JSON.stringify(fc));
  console.log(`war levels: enemy aces at the start ${WAR.aces.slice(1).join('/')}, in Gen ${WAR.aceGen.slice(1).join('/')}; ${geared} of ${late} Gen 4+ aces carry that generation's gear (${seen.join(', ')}); 5-star contract shows ${stars(b3, top)} stars at level 3 with ${count(b3)} squads on the board against ${count(b0)}; a won run of 8 contracts pays ${p0} then ${p2} at level 2; ${foes.length} Gen 5 aces dealt ${Math.round(dmg)} damage in 90 s`);
}

/* ---------- Gen 6: needs war level 1 won, and carries the Limiter release ---------- */
import { GEN_MAX, LIMITER } from '../src/core/config';
import { attScore, defScore, useLimiter } from '../src/sim/battle';
import { warLock } from '../src/campaign/meta';
{
  const bank = blankMeta(); bank.pts = 500; for (let i = 0; i < 4; i++) if (buyMeta(bank, 'forge')) throw new Error('the first four Machine generation levels need no war level');
  if (!buyMeta(bank, 'forge') || !warLock(bank, 'forge') || bank.up.forge !== 4) throw new Error('Gen 6 should need war level 1 won');
  bank.war = 1; if (!buyMeta(bank, 'forge')) throw new Error('winning only the ordinary war should not open Gen 6');
  bank.war = 2; if (buyMeta(bank, 'forge') || (bank.up.forge as number) !== 5) throw new Error('winning war level 1 should open Gen 6');
  const c = newCampaign('G6', 0, 7700, false, { forge: 5 }); c.funds = 400000; const sq = c.squads[0]; c.pending.push({ squadId: sq.id, name: 'Kit Arden', path: 'ace', lineage: 'blade' }); promote(c, c.pending[0], 'new');
  const h = c.heroes[0]; h.pilot.stats = { re: 9, pi: 12, sh: 8, me: 9, en: 9, co: 4 };
  { const base = newCampaign('G0', 0, 7700); base.funds = 1e6; base.pending.push({ squadId: base.squads[0].id, name: 'Kit Arden', path: 'ace', lineage: 'blade' }); promote(base, base.pending[0], 'new');
    const f5 = newCampaign('G0', 0, 7700, false, { forge: 5 }); f5.funds = 1e6; f5.pending.push({ squadId: f5.squads[0].id, name: 'Kit Arden', path: 'ace', lineage: 'blade' }); promote(f5, f5.pending[0], 'new');
    const p0 = base.heroes[0].pilot.stats.pi, p5 = f5.heroes[0].pilot.stats.pi; if (p5 !== Math.min(10, p0 + 5)) throw new Error(`Machine generation 5 should give a new ace 5 more Piloting: ${p0} then ${p5}`); }
  if (genCeil(c) !== 6 || h.suit.gen !== 6 || !suitSpec(h.pilot, h.suit).limiter || suitSpec(h.pilot, { ...h.suit, gen: 5 }).limiter) throw new Error(`Gen 6 custom suits should carry the Limiter release: Gen ${h.suit.gen}`);
  // in a fight: on, then spent, then the cooldown
  c.rep = 8; genBoard(c); const m = c.board.find(x => x.diff === 2)!, setup = buildSetup(c, m, { squads: c.squads.map(q => q.id), heroes: [h.id] }); setup.fx = false; setup.skipDeploy = true; setup.cmdAI = [false, true];
  const G = createBattle(setup), u = G.U.find(q => q.ref === h.id)!; u.ai = false;
  const free = () => { u.state = 'idle'; u.stunT = 0; };
  free(); if (!useLimiter(G, u) || u.limT !== LIMITER.t || useLimiter(G, u)) throw new Error('the Limiter release should start once');
  const foe = G.U.find(q => q.side === 1 && q.type === 'sq')!, w = u.wp.find(q => q.w.melee)!.w;
  const score = () => { u.focus = u.maxF; u.stunT = 0; u.headT = 0; u.backT = 0; u.fearOn = false; return { a: attScore(G, u, u.wp[0], foe), d: defScore(G, u, foe, w) }; };
  const on = score(); u.heat = 99; u.hot = true; step(G); if (u.heat !== 0 || u.hot) throw new Error('no heat while the limiter is released');
  u.limT = 1e-4; step(G); const spent = { ...score(), x: u.limX };
  u.limX = 0; const after = score();
  if (!(spent.x > 0) || on.a - after.a !== LIMITER.att || after.a - spent.a !== LIMITER.xAtt || after.d - spent.d !== LIMITER.xDef || on.d - after.d !== LIMITER.def) throw new Error(`the limiter should lift attack and defence, then leave the suit spent: ${JSON.stringify({ on, spent, after })}`);
  free(); if (useLimiter(G, u)) throw new Error('the limiter should wait for its cooldown');
  u.limCd = 0; if (!useLimiter(G, u)) throw new Error('the limiter should work again after its cooldown');
  parse(JSON.stringify(c));
  console.log(`gen 6: needs war level 1 won; custom suits built as Gen ${h.suit.gen} with ${suitSpec(h.pilot, h.suit).hp} health; limiter attack ${after.a} → ${on.a} on, ${spent.a} spent; defence ${after.d} → ${on.d} on, ${spent.d} spent`);
}

/* ---------- Gen 7 to 10: overdrive, neural link, awakening, resonance field ---------- */
import { AWAKEN, NEURAL, OVERDRIVE, odOf, RESONANCE } from '../src/core/config';
import { targetable, cutAway, neural, selfDestruct, shoot, useOverdrive, useResonance, useSweep, alive } from '../src/sim/battle';
{
  const bank = blankMeta(); bank.pts = 2000; bank.war = 2; for (let i = 0; i < 5; i++) buyMeta(bank, 'forge');
  if (bank.up.forge !== 5 || !buyMeta(bank, 'forge')) throw new Error('Gen 7 should need war level 2 won');
  bank.war = 6; for (let i = 0; i < 4; i++) if (buyMeta(bank, 'forge')) throw new Error('Gen 7 to 10 should open as war levels are won');
  if ((bank.up.forge as number) !== 9 || GEN_MAX !== 10) throw new Error('Machine generation should stop at Gen 10');
  const c = newCampaign('G10', 0, 7900, false, { forge: 9 }); c.funds = 1e6; c.pending.push({ squadId: c.squads[0].id, name: 'Kit Arden', path: 'ace', lineage: 'general' }); promote(c, c.pending[0], 'new');
  const h = c.heroes[0]; h.pilot.stats = { re: 9, pi: 12, sh: 9, me: 8, en: 9, co: 4 };
  const sp = suitSpec(h.pilot, h.suit); if (h.suit.gen !== 10 || sp.sgen !== 10 || !sp.limiter || sp.deficit) throw new Error(`Gen 10 custom suit expected: Gen ${h.suit.gen}, short ${sp.deficit}`);
  c.rep = 8; genBoard(c); const m = c.board.find(x => x.diff === 3)!, setup = buildSetup(c, m, { squads: c.squads.map(q => q.id), heroes: [h.id] }); setup.fx = false; setup.skipDeploy = true; setup.cmdAI = [false, true];
  const G = createBattle(setup), u = G.U.find(q => q.ref === h.id)!; u.ai = false;
  if (!u.od || !u.nl || !u.aw || !u.rs || !u.lim) throw new Error('a Gen 10 suit should carry all five systems');
  const foe = G.U.find(q => q.side === 1 && q.type === 'sq')!, w = foe.wp[0].w;
  const calm = () => { u.stunT = 0; u.headT = 0; u.backT = 0; u.fearOn = false; u.state = 'idle'; };
  // neural link: Focus decides
  u.focus = u.maxF; if (neural(u) !== 2) throw new Error('the neural link should give +2 at full Focus'); u.focus = u.maxF * (NEURAL.steps[0] + 0.05); if (neural(u) !== 1) throw new Error('+1 above half Focus'); u.focus = u.maxF * 0.3; if (neural(u) !== 0) throw new Error('nothing at low Focus');
  // overdrive: defence up, then Focus spent
  calm(); u.focus = u.maxF; const d0 = defScore(G, u, foe, w); if (!useOverdrive(G, u) || useOverdrive(G, u)) throw new Error('overdrive should start once');
  if (defScore(G, u, foe, w) - d0 !== odOf(u.gen).def) throw new Error('overdrive should raise defence');
  u.odT = 1e-4; step(G); if (!(u.odX > 0) || !(u.focus <= u.maxF * OVERDRIVE.focus + 1e-6)) throw new Error('overdrive should leave the pilot spent');
  // awakening: on its own, once
  u.odX = 0; calm(); u.focus = u.maxF * 0.2; u.hp = u.max * (AWAKEN.hp - 0.05); step(G);
  if (!u.awUsed || !(u.awT > 0) || u.focus < u.maxF * 0.9) throw new Error('awakening should start below the health line and refill Focus');
  const a1 = attScore(G, u, u.wp[0], foe); u.awT = 0; const a0 = attScore(G, u, u.wp[0], foe); if (a1 - a0 !== AWAKEN.att) throw new Error('awakening should raise attack');
  u.hp = u.max * 0.1; step(G); if (u.awT > 0) throw new Error('awakening should happen once a battle');
  // resonance field: ranged shots at friends nearby miss, enemies nearby cannot fire
  u.hp = u.max; calm(); const mate = G.U.find(q => q.side === 0 && q.type === 'sq')!; mate.x = u.x + 10; mate.y = u.y; foe.x = u.x + 30; foe.y = u.y + 5;
  if (!useResonance(G, u) || useResonance(G, u)) throw new Error('the resonance field should open once a battle');
  step(G); if (!(foe.silT > 0)) throw new Error('an enemy inside the field should be unable to fire');
  const gun = G.U.find(q => q.side === 1 && q.type === 'sq' && q !== foe && q.wp.some(x => !x.w.melee))!;
  gun.x = u.x + 200; gun.y = u.y; let hits = 0; const shots = 40;
  for (let i = 0; i < shots; i++) { const ok = shoot(G, gun, gun.wp.find(x => !x.w.melee)!, mate); if (ok) hits++; }
  if (hits) throw new Error(`no ranged shot should hit inside the resonance field: ${hits} of ${shots}`);
  u.rsT = 1e-4; step(G); let after = 0; for (let i = 0; i < shots; i++) if (shoot(G, gun, gun.wp.find(x => !x.w.melee)!, mate)) after++;
  if (!after) throw new Error('shots should hit again once the field closes');
  parse(JSON.stringify(c));
  console.log(`gen 7-10: Gen 10 suit health ${sp.hp}, Piloting need ${sp.req}; overdrive defence +${OVERDRIVE.def}; neural link 0/1/2; awakening attack ${a0} → ${a1}; resonance field: 0 of ${shots} shots hit inside, ${after} after`);
}

/* ---------- the swarm battle: every kept ace, a core that must be reached ---------- */
import { SWARM, SWEEP } from '../src/core/config';
import { swarmRoster, swarmSetup } from '../src/campaign/swarm';
{
  // a finished run now keeps the main character as a pilot and every ace's parts
  const lc = newCampaign('Life', 0, 8100, false, { forge: 3 }); newLead(lc, 'Neil Varga', 'A', 'ice', 'eye'); lc.funds = 1e6;
  const lp = lc.pending.find(p => p.lead) ?? { squadId: lc.squads.find(q => q.id === lc.lead!.squad)!.id, name: 'Neil Varga', path: 'ace' as const, lineage: 'blade' as const, lead: true }; if (!lc.pending.includes(lp)) lc.pending.push(lp); promote(lc, lp, 'new');
  const rec = lifeRecord(lc)!; if (!rec.pilot || rec.pilot.gen !== 4 || !rec.aces?.[0]?.parts) throw new Error(`a finished life should keep the main character's pilot and each ace's parts: ${JSON.stringify(rec.pilot)}`);
  const st = (k: number) => ({ re: k, pi: k + 1, sh: k, me: k, en: k, co: 4 });
  const life = (i: number, gen: number, extra: { name: string }[] = []): Life => ({ id: `L${i}`, name: `Lead ${i} Morrow`, title: 'x', how: 'won', week: 9, nature: 'ice', talents: {}, story: [], kills: 0, missions: 0, life: 1, commander: 'C',
    pilot: { rank: 5, stats: st(10), lineage: 'blade', gen, parts: { head: 3, gen: 3, legs: 3, bp: 'thr', w1: 'saber', w1t: 3, w2: 'mg', w2t: 2 } },
    aces: [{ name: `Lead ${i} Morrow`, rank: 5, lineage: 'blade', gen, stats: st(10) }, { name: `Wing ${i} Holt`, rank: 5, lineage: 'general', gen, stats: st(9) }, ...extra.map(e => ({ name: e.name, rank: 4, lineage: 'fortress' as const, gen, stats: st(8) }))] });
  const old: Life = { ...life(9, 2), pilot: undefined, suit: { lineage: 'marksman', gen: 2 } };
  const lives = [old, life(1, 3, [{ name: 'Wing 1 Holt' }]), life(2, 6, [{ name: 'Rook Cho' }])];
  const roster = swarmRoster(lives);
  if (roster.length !== 7 || roster[0].name !== 'Lead 2 Morrow' || !roster[0].lead || new Set(roster.map(a => a.name)).size !== roster.length || roster.find(a => a.name === 'Lead 9 Morrow')?.gen !== 2) throw new Error(`the roster should hold every kept ace once, latest main character first: ${roster.map(a => a.name)}`);
  if (swarmRoster([]).length) throw new Error('no kept lives, no aces');
  const { setup } = swarmSetup(lives, 4242); setup.fx = false; setup.skipDeploy = true; setup.cmdAI = [true, true];
  const nSq = Object.values(SWARM.army).reduce((a, b) => a + b, 0);
  if (setup.armies[0].squads.length !== nSq || setup.armies[0].heroes.length !== roster.length || setup.armies[0].heroes.some(h => h.spec.hp <= 0)) throw new Error('the swarm army should be every kept ace and a fixed set of squads');
  if (swarmSetup([...lives, life(3, 3), life(4, 3)], 1).setup.armies[0].squads.length !== nSq) throw new Error('the squads should not depend on the number of aces');
  const G = createBattle(setup), core = G.U.find(u => u.type === 'ship' && u.side === 1)!;
  const hp0 = core.hp; const shooter = G.U.find(u => u.side === 0 && u.type === 'hero')!; for (let i = 0; i < 30; i++) shoot(G, shooter, shooter.wp[0], core, { mult: 50 });
  if (core.hp !== hp0) throw new Error('the core should not take damage');
  // sealed: an ace at the core does not count yet
  shooter.x = core.x - core.rad - 5; shooter.y = core.y; for (let i = 0; i < 20 * 3; i++) step(G); if (G.swarm!.prog > 0 || G.swarm!.open) throw new Error('the core should be sealed at first');
  let k = 0; while (!G.over && k++ < 20 * 60 * 16) step(G);
  const res = result(G); if (!G.swarm!.wave || (res.outcome === 'win' && (!G.swarm!.open || G.swarm!.downed < SWARM.openAt))) throw new Error(`a swarm win should need the core open: ${res.outcome} ${G.swarm!.downed}`);
  // waves keep coming, and time runs out
  const H2 = createBattle({ ...swarmSetup([life(5, 1)], 9).setup, fx: false, skipDeploy: true, cmdAI: [true, true] }); H2.limit = 60; let j = 0; while (!H2.over && j++ < 20 * 120) step(H2);
  if (H2.over?.outcome === 'win' || H2.swarm!.wave < 3) throw new Error(`a short swarm battle should not be won and should send waves: ${H2.over?.outcome} wave ${H2.swarm!.wave}`);
  // infection: a swarm strike infects, a facing shield keeps it out, support squads clean it, and at 100 the unit turns
  { const T = createBattle({ ...swarmSetup([life(6, 10)], 77).setup, fx: false, skipDeploy: true, cmdAI: [false, true] });
    for (let i = 0; i < 20 * 20; i++) step(T); // the first waves are on the field
    const sw = T.U.find(u => u.sw && u.side === 1 && alive(u))!, sq = T.U.find(u => u.side === 0 && u.type === 'sq' && u.role === 'assault')!, ace = T.U.find(u => u.side === 0 && u.type === 'hero')!;
    sq.ai = false; ace.ai = false; for (const u of T.U) if (u.side === 0 && u.role === 'support') u.x = -999; // no cleaning for this part
    const axe = sw.wp.find(x => x.w.melee)!; let n = 0; while (sq.inf === 0 && n++ < 200) shoot(T, sw, axe, sq); if (!(sq.inf > 0)) throw new Error('a swarm strike should infect a squad');
    sq.inf = 99.99; step(T); if (sq.side !== 1 || !sq.sw || !T.swarm!.turned.includes(sq.name)) throw new Error('a unit at 100% infection should turn to the swarm');
    const sh = T.U.find(u => u.side === 0 && u.type === 'sq' && u.shield && alive(u)); if (sh) { sh.ai = false; sh.shieldHp = 999; sh.fx = 1; sh.fy = 0; sw.x = sh.x + 10; sw.y = sh.y; const i0 = sh.inf; for (let i = 0; i < 60; i++) shoot(T, sw, axe, sh); if (sh.inf !== i0) throw new Error('a shield facing the swarm should keep the infection out'); }
    ace.inf = 70; const hp0 = ace.hp; if (!cutAway(T, ace) || ace.inf !== 10 || !(ace.hp < hp0)) throw new Error('cutting away should take most of the infection and some health');
    ace.inf = 60; const near = T.U.filter(u => u.sw && u.side === 1 && alive(u)).slice(0, 3); for (const e of near) { e.x = ace.x + 15; e.y = ace.y; }
    if (!selfDestruct(T, ace) || !ace.dead || near.some(e => alive(e)) || !T.swarm!.spent.includes(ace.name)) throw new Error('a self-destruct should take the swarm within reach down, and the pilot with it');
    // sweep beam: Gen 10 only
    const g10 = T.U.find(u => u.side === 0 && u.type === 'hero' && !u.dead && u.swp); const g9 = swarmSetup([life(7, 9)], 5).setup.armies[0].heroes[0];
    if (!g10 || (g9.spec.sgen ?? 0) >= SWEEP.gen) throw new Error('only Gen 10 should carry the sweep beam');
    g10.state = 'idle'; g10.stunT = 0; const line = T.U.filter(u => u.sw && u.side === 1 && alive(u)).slice(0, 4); for (const e of T.U) if (e.side === 1 && e.type !== 'ship' && !line.includes(e)) { e.x = g10.x; e.y = g10.y + 900; } line.forEach((e, i) => { e.x = g10.x + 60 + i * 40; e.y = g10.y; });
    for (const u of T.U) if (u.side === 0 && u !== g10 && Math.abs(u.y - g10.y) < 30 && u.x > g10.x) u.y += 80;
    g10.swpCd = 0; if (!useSweep(T, g10)) throw new Error("the sweep beam should fire at a line of swarm units");
    if (line.some(e => alive(e)) || !(g10.swpCd > 0) || useSweep(T, g10)) throw new Error('the sweep beam should clear the enemy in its line, then wait');
  }
  console.log(`swarm: ${roster.length} kept aces + ${nSq} squads; ${res.outcome} in ${Math.round(G.t)} s after ${G.swarm!.wave} waves, ${G.swarm!.downed} swarm suits destroyed (core opens at ${SWARM.openAt})`);
}

/* ---------- the mothership: parts, moving, main cannon ---------- */
import { SHIP_PARTS, SHIP_RULES, shipSpecOf } from '../src/core/config';
import { buyShipPart } from '../src/campaign/actions';
import { shipOf, shipRepair, shipUpkeep, startShip } from '../src/campaign/state';
import { chargeBeam, fireBeam, moveShip, nAlive, ship as shipOfSide, slotsFree } from '../src/sim/battle';
{
  const c = newCampaign('Ship', 0, 9900); if (JSON.stringify(c.ship) !== JSON.stringify({ hull: 1, guns: 1, beam: 1, engine: 1, hangar: 1 })) throw new Error(`a campaign should start with Mk I parts: ${JSON.stringify(c.ship)}`);
  if (JSON.stringify(newCampaign('Ship', 0, 1, false, { yard: 2 }).ship) !== JSON.stringify({ hull: 3, guns: 3, beam: 3, engine: 3, hangar: 3 })) throw new Error('the Shipyard upgrade should start parts higher');
  const old = JSON.parse(JSON.stringify(c)); delete old.ship; if (!parse(JSON.stringify(old))!.ship) throw new Error('an older save should get a standard mothership');
  const up0 = shipUpkeep(c), rep0 = shipRepair(c); c.funds = 1e6;
  if (buyShipPart(c, 'hull') || c.ship!.hull !== 2 || c.funds !== 1e6 - SHIP_PARTS.hull[2]!.price || !(shipUpkeep(c) > up0) || !(shipRepair(c) > rep0)) throw new Error('buying a part should fit it and cost upkeep and repairs more');
  buyShipPart(c, 'hull'); if (!buyShipPart(c, 'hull')) throw new Error('Mk III is the best a part gets');
  c.funds = 0; if (!buyShipPart(c, 'engine')) throw new Error('a part should not be bought without the money');
  c.funds = 1e6; buyShipPart(c, 'hangar'); buyShipPart(c, 'engine');
  const sp = shipOf(c); if (sp.hp !== SHIP_PARTS.hull[3]!.hp || sp.slots !== 5 || sp.speed !== SHIP_PARTS.engine[2]!.speed) throw new Error('the battle spec should follow the parts');
  // in a battle: the parts are there, the ship moves, the cannon fires and waits
  c.rep = 8; genBoard(c); const m = c.board.find(x => x.diff === 5)!, setup = buildSetup(c, m, { squads: c.squads.map(q => q.id), heroes: [] }); setup.fx = false; setup.skipDeploy = true;
  const G = createBattle(setup), s0 = shipOfSide(G, 0)!, s1 = shipOfSide(G, 1)!;
  if (s0.max !== sp.hp || slotsFree(G, 0) !== 5 || !s0.beam || !s1.beam || s1.max <= SHIP_PARTS.hull[1]!.hp) throw new Error('both motherships should carry their parts into battle; a 5-star enemy has a better ship with a cannon');
  s0.ai = false; s1.ai = false; const x0 = s0.x; moveShip(G, s0, x0 + 200, s0.y); for (let i = 0; i < 20 * 5; i++) step(G);
  if (!(s0.x > x0 + sp.speed * 4) || s0.x > x0 + sp.speed * 6) throw new Error(`the mothership should move at its engine speed: ${x0} to ${s0.x}`);
  if (fireBeam(G, s0)) throw new Error('the cannon should not fire before it is ready');
  s0.bmCd = 0; const foes = G.U.filter(u => u.side === 1 && u.type === 'sq').slice(0, 4); foes.forEach((e, i) => { e.x = s0.x + 80 + i * 60; e.y = s0.y; for (const q of e.suits) { q.x = e.x; q.y = e.y; } });
  for (const u of G.U) if (u.side === 0 && u.type === 'sq' && Math.abs(u.y - s0.y) < 40) u.y = s0.y + 150;
  const before = foes.reduce((n, e) => n + nAlive(e), 0);
  if (!fireBeam(G, s0) || !(s0.bmCd > 0) || fireBeam(G, s0)) throw new Error('the cannon should fire once, then wait');
  const after = foes.reduce((n, e) => n + nAlive(e), 0); if (!(after < before)) throw new Error(`the cannon should destroy suits in its line: ${before} then ${after}`);
  // charging the main cannon warns friendly squads in the firing corridor so they spread out before it fires
  s0.bmCd = 0; const ally = G.U.find(u => u.side === 0 && u.type === 'sq' && nAlive(u) > 0)!, foes2 = G.U.filter(u => u.side === 1 && u.type === 'sq' && nAlive(u) > 0).slice(0, 4);
  ally.x = s0.x + 120; ally.y = s0.y + 4; ally.tx = ally.x; ally.ty = ally.y;
  foes2.forEach((e, i) => { e.x = s0.x + 260 + i * 40; e.y = s0.y; for (const q of e.suits) { q.x = e.x; q.y = e.y; } });
  const ay0 = ally.y;
  if (!chargeBeam(G, s0) || !s0.bmCharge) throw new Error('chargeBeam should start the cannon warning');
  for (let i = 0; i < 20 * 3; i++) step(G);
  if (s0.bmCharge || !(Math.abs(ally.y - ay0) > 15)) throw new Error(`friendly squad should spread out of the cannon line: y ${ay0} -> ${ally.y}`);
  // Newtype-tier opposing ace (high Reaction & Piloting) senses the charging cannon line and dodges out of it
  const ntAce = G.U.find(u => u.type === 'hero')!;
  if (ntAce) {
    const opp = ntAce.side === 0 ? s1 : s0; opp.bmCd = 0; opp.fx = ntAce.side === 0 ? -1 : 1;
    ntAce.state = 'idle'; ntAce.x = opp.x + (ntAce.side === 0 ? -180 : 180); ntAce.y = opp.y + 4; ntAce.tx = ntAce.x; ntAce.ty = ntAce.y; ntAce.st.re = 9; ntAce.st.pi = 8; ntAce.hp = ntAce.max;
    const ntY0 = ntAce.y;
    if (!chargeBeam(G, opp) || !opp.bmCharge) throw new Error('chargeBeam should target line with opposing ace');
    for (let i = 0; i < 20 * 3; i++) step(G);
    if (!(Math.abs(ntAce.y - ntY0) > 20) || ntAce.hp < ntAce.max) throw new Error(`Newtype ace should dodge cannon line: y ${ntY0} -> ${ntAce.y}, hp ${ntAce.hp}/${ntAce.max}`);
  }
  console.log(`mothership: Mk III hull ${sp.hp} health; moved ${Math.round(s0.x - x0)} m in 5 s; cannon took ${before} suits to ${after}; upkeep ${up0} to ${shipUpkeep(c)}; repairs ${rep0} to ${shipRepair(c)}`);
}

/* ---------- a rebuilt suit keeps what was fitted; only what the new frame cannot carry comes off, and goes back to the stores ---------- */
{
  const st = { re: 7, pi: 7, sh: 7, me: 6, en: 6, co: 4 };
  const mk = (lin: 'general' | 'fortress') => { const c = newCampaign('Fit', 0, 7100), h = newHero(c, 'Kit Arden', 5, { ...st }, lin, '#fff', false); c.heroes.push(h); c.funds = 400000; return { c, h }; };
  const fitOn = (c: Campaign, h: Campaign['heroes'][number], parts: [Slot, string, string][]) => { for (const [slot, v, item] of parts) { c.inv[item] = 1; const e = setPart(c, h, slot, v); if (e) throw new Error(`could not fit ${item}: ${e}`); } };
  // Gen 1 to Gen 2 on the same frame: everything stays on
  const a = mk('general'); fitOn(a.c, a.h, [['gen', '3', 'gen3'], ['w1', 'rifle:3', 'w_rifle_3'], ['head', '2', 'head2'], ['legs', '2', 'legs2'], ['bp', 'thr', 'bp_thr']]);
  const before = JSON.stringify(a.h.suit.parts), inv0 = JSON.stringify(a.c.inv);
  if (upgradeGen2(a.c, a.h, 'general', false) || a.h.suit.gen !== 2 || JSON.stringify(a.h.suit.parts) !== before || JSON.stringify(a.c.inv) !== inv0 || takeFitNote() || !suitSpec(a.h.pilot, a.h.suit).ok) throw new Error(`a Gen 2 rebuild should keep every fitted part: ${before} became ${JSON.stringify(a.h.suit.parts)}`);
  // the flagship rebuild keeps them as well
  a.c.blueprints.push('general'); if (buildGen3(a.c, a.h, 'general')) throw new Error('the flagship should be ordered'); for (let w = 0; w < ECON.gen3Weeks + 1 && a.h.suit.gen < 3; w++) endWeek(a.c);
  if ((a.h.suit.gen as number) !== 3 || JSON.stringify(a.h.suit.parts) !== before) throw new Error('a Gen 3 rebuild should keep every fitted part');
  // a finished flagship can change to any other style, keeping its generation and what the new frame can carry
  const f0 = a.c.funds; if (restyle(a.c, a.h, 'general') === '' || restyle(a.c, a.h, 'blade') || a.h.suit.lineage !== 'blade' || (a.h.suit.gen as number) !== 3 || a.c.funds !== f0 - ECON.restyle || !suitSpec(a.h.pilot, a.h.suit).ok) throw new Error(`a flagship should be rebuilt in another style for ${ECON.restyle}: ${a.h.suit.lineage} Gen ${a.h.suit.gen}`);
  takeFitNote(); const young = mk('general'); if (!restyle(young.c, young.h, 'blade')) throw new Error('only a flagship should be able to change style this way');
  // a heavy loadout moved to a light frame: what does not fit comes off and is not lost
  const b = mk('fortress'); fitOn(b.c, b.h, [['w1', 'gat:2', 'w_gat_2'], ['bp', 'shd', 'bp_shd']]);
  const heavy = suitSpec(b.h.pilot, b.h.suit).weight; if (refit(b.c, b.h, 'raider')) throw new Error('the refit should be paid for');
  const sp = suitSpec(b.h.pilot, b.h.suit), note = takeFitNote();
  if (!sp.ok || !(heavy > sp.wl) || !note || !b.c.inv.bp_shd || b.h.suit.parts.bp) throw new Error(`a frame that cannot carry the loadout should hand the extra back to the stores: weight ${heavy} on a limit of ${sp.wl}, now ${sp.weight}, shield in stores ${b.c.inv.bp_shd}, note "${note}"`);
  if (b.h.suit.parts.w1 === 'gat' ? b.c.inv.w_gat_2 : b.c.inv.w_gat_2 !== 1) throw new Error('a weapon that came off should be in the stores, and one that stayed should not');
  console.log(`rebuild: Gen 2 and Gen 3 kept ${before}; Fortress loadout of weight ${heavy} on a Raider (limit ${sp.wl}): ${note}`);
}


/* ---------- remote pods that fly round to the side, and the wide-area gear ---------- */
import { FIN, MAP, SAT, BP_REMOTE, GEAR_GEN as GG } from '../src/core/config';
import { useMap, useSat, pierce } from '../src/sim/battle';
import { BACKPACKS, WEAPONS } from '../src/core/config';
{
  const c = newCampaign('Pods', 0, 8100, false, { forge: 9 }); c.funds = 1e6; c.pending.push({ squadId: c.squads[0].id, name: 'Kit Arden', path: 'ace', lineage: 'general' }); promote(c, c.pending[0], 'new');
  const h = c.heroes[0]; h.pilot.stats = { re: 10, pi: 12, sh: 10, me: 8, en: 10, co: 4 }; h.suit.parts.gen = 3;
  c.rep = 8; genBoard(c); const m = c.board.find(x => x.diff === 3)!;
  const fight = (bp: string, w1 = 'rifle') => {
    h.suit.parts.bp = bp; h.suit.parts.w1 = w1; h.suit.parts.w1t = 1; h.suit.parts.w2 = ''; const setup = buildSetup(c, m, { squads: c.squads.map(q => q.id), heroes: [h.id] }); setup.fx = false; setup.skipDeploy = true; setup.cmdAI = [false, true];
    const G = createBattle(setup), u = G.U.find(q => q.ref === h.id)!; u.ai = false; return { G, u };
  };
  for (const [bp, wid] of Object.entries(BP_REMOTE)) if (bp !== 'tal') { const { u } = fight(bp); if (u.pods.length !== (WEAPONS[wid].pods ?? 0)) throw new Error(`${bp} should launch ${WEAPONS[wid].pods} pods: ${u.pods.length}`); }
  // pods spread round a target's sides and back, so a front shield does not stop them
  const side = () => { const { G, u } = fight('bit'); const t = G.U.find(q => q.side === 1 && q.type === 'sq')!; t.x = u.x + 80; t.y = u.y; t.fx = -1; t.fy = 0; u.locked = [t]; u.lockT = G.t; for (let i = 0; i < 40; i++) { u.lockT = G.t; step(G); } const p = u.pods[0], dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy); return (dx * t.fx + dy * t.fy) / d; };
  const dot = side(); if (dot > 0.5) throw new Error(`a pod at work should sit to the side or behind its target, not in front: ${dot.toFixed(2)}`);
  // burst drones are spent; wired claws hold an ace in place; a long beam cannon goes through a line
  { const { G, u } = fight('bom'); const t = G.U.find(q => q.side === 1 && q.type === 'sq')!; t.x = u.x + 60; t.y = u.y; for (let i = 0; i < 400 && u.pods.some(p => !p.gone); i++) { u.target = t; step(G); } const x = u.wp.find(q => q.w.id === 'burst')!; const spent = u.pods.filter(p => p.gone).length; if (!spent || spent !== 6 - x.ammo) throw new Error(`one drone is spent per burst: ${spent} gone, ${x.ammo} left`); }
  { const { G, u } = fight('wir'); const foe = G.U.find(q => q.side === 1 && q.type === 'hero') ?? G.U.find(q => q.side === 1 && q.type === 'sq')!; const x = u.wp.find(q => q.w.id === 'wire')!; for (let i = 0; i < 30 && !(foe.snT > 0) && !(foe.slowT > 0); i++) shoot(G, u, x, foe, { from: { x: foe.x, y: foe.y + 10 } }); if (!(foe.snT > 0) && !(foe.slowT > 0)) throw new Error('a wired claw hit should hold the target'); }
  { const { G, u } = fight('', 'lbc'); const sq = G.U.filter(q => q.side === 1 && q.type === 'sq').slice(0, 3); sq.forEach((q, i) => { q.x = u.x + 60 + i * 50; q.y = u.y; }); const hpOf = (q: typeof sq[0]) => q.suits.reduce((n, x: any) => n + (x.hp ?? 0), 0) + q.hp, hp0 = sq.map(hpOf); u.st.sh = 40; for (let i = 0; i < 4; i++) pierce(G, u, u.wp[0], sq[0]); if (!(hpOf(sq[1]) < hp0[1]) || !(hpOf(sq[2]) < hp0[2])) throw new Error('the long beam cannon should go on through the line'); }
  // fin barrier: closes when the suit is hit hard
  { const { G, u } = fight('fin'); u.hp = u.max * (FIN.at - 0.1); u.underT = 0; step(G); if (!(u.finT > 0) || u.shieldHp !== FIN.hp || !u.shieldAll) throw new Error('the fin pods should close into a barrier'); u.finT = 1e-4; step(G); if (u.shieldHp || !(u.finCd > 0)) throw new Error('the barrier should open again and wait'); }
  // MAP launcher: one shell over a crowd, twice a battle
  { const { G, u } = fight('map'); u.wideCd = 0; const sq = G.U.filter(q => q.side === 1 && q.type === 'sq'); sq.forEach((q, i) => { q.x = u.x + 150 + (i % 3) * 10; q.y = u.y + Math.floor(i / 3) * 10; for (const o of G.U) if (o.side === 1) o.vis[0] = true; }); const tot = () => sq.reduce((a, q) => a + q.suits.reduce((n, x: any) => n + (x.dead ? 0 : x.hp ?? 0), 0), 0), hp0 = tot();
    if (!useMap(G, u, 3)) throw new Error('the MAP launcher should fire at a crowd'); const hp1 = tot(); if (!(hp1 < hp0)) throw new Error('the MAP shell should hurt the crowd'); if (useMap(G, u, 1)) throw new Error('then wait'); u.wideCd = 0; useMap(G, u, 1); u.wideCd = 0; if (useMap(G, u, 1)) throw new Error(`only ${MAP.uses} shells a battle`); }
  // satellite cannon: stand still, charge, then one huge beam
  { const { G, u } = fight('sat'); u.wideCd = 0; const sq = G.U.filter(q => q.side === 1 && q.type === 'sq').slice(0, 9); sq.forEach((q, i) => { q.x = u.x + 100 + i * 40; q.y = u.y; }); const n0 = sq.filter(q => q.hp > 0).length;
    if (!useSat(G, u, 3)) throw new Error('the satellite cannon should start charging'); const x0 = u.x; u.tx = u.x + 100; for (let i = 0; i < SAT.charge / DT - 2; i++) step(G); if (Math.abs(u.x - x0) > 0.5) throw new Error('a charging suit should stand still'); for (let i = 0; i < 5; i++) step(G);
    const n1 = sq.filter(q => q.hp > 0 && q.suits.some(s => !s.dead)).length; if (!(n1 < n0)) throw new Error(`the satellite beam should wipe out squads in its line: ${n0} → ${n1}`); if (useSat(G, u, 1)) throw new Error('once a battle'); }
  for (const k of Object.keys(GG)) if (!BACKPACKS[k] && !WEAPONS[k] && !['claw'].includes(k)) throw new Error(`gear gen entry without gear: ${k}`);
  console.log(`pods: ${Object.keys(BP_REMOTE).length} remote racks; a working pod sits at ${dot.toFixed(2)} of front (side/back); burst drones spent, wired claws hold, long beam cannon pierces, fin barrier ${FIN.hp}, MAP ×${MAP.uses}, satellite cannon once`);
}

/* ---------- the commander's directive, and squads past Gen 3 and level 5 ---------- */
import { sqTop, sqMaxRank, sqStatCap } from '../src/campaign/state';
import { META as MT, warLock as WL } from '../src/campaign/meta';
import { SQ_GEN_MAX, SQUAD_RANK_XP as SRX, WAR as WR } from '../src/core/config';
{
  const c = newCampaign('Dir', 0, 8300, false); c.rep = 6; genBoard(c);
  const cap = c.board.find(m => m.type === 'capture'), hold = c.board.find(m => m.type === 'hold'), as = c.board.find(m => m.type === 'assault');
  const st = (m: Mission | undefined) => m ? buildSetup(c, m, { squads: c.squads.map(q => q.id), heroes: [] }).stance![0] : '-';
  if ((cap && st(cap) !== 'objective') || (hold && st(hold) !== 'hold') || (as && st(as) !== 'advance')) throw new Error(`by default the opening order follows the mission: ${st(cap)} ${st(hold)} ${st(as)}`);
  c.order = 'advance'; if ((cap && st(cap) !== 'advance') || (hold && st(hold) !== 'advance')) throw new Error(`a chosen directive should override the mission type: ${st(cap)} ${st(hold)}`);
  c.order = 'protect'; if (as && st(as) !== 'protect') throw new Error('every directive should reach the battle');
  const scrap = c.board.find(m => m.type === 'scrap')!; if (st(scrap) !== 'objective') throw new Error('salvage runs still start on the salvage');
  // upgrades: locks, then caps in a run
  const bank = blankMeta(); bank.pts = 999; bank.war = 1;
  if (!buyMeta(bank, 'sqgen')) throw new Error('the Mass-production line should need war level 1 won'); bank.war = 2;
  if (buyMeta(bank, 'sqgen') || !buyMeta(bank, 'sqgen')) throw new Error('level 1 after war 1, level 2 after war 3');
  { const b2 = blankMeta(); b2.pts = 999; b2.war = 9; buyMeta(b2, 'gen'); buyMeta(b2, 'gen'); if (!WL(b2, 'gen')) throw new Error('Newer suits past Gen 3 should need the Mass-production line'); buyMeta(b2, 'sqgen'); if (WL(b2, 'gen')) throw new Error('then open'); }
  bank.war = 9; buyMeta(bank, 'sqgen'); buyMeta(bank, 'sqgen'); buyMeta(bank, 'gen'); buyMeta(bank, 'gen');
  for (let i = 0; i < 3; i++) if (buyMeta(bank, 'gen')) throw new Error(`Newer suits ${i + 3} should open with the line: ${buyMeta(bank, 'gen')}`);
  for (let i = 0; i < 3; i++) buyMeta(bank, 'sqlv');
  if (bank.up.sqgen !== 3 || bank.up.gen !== 5 || bank.up.sqlv !== 3) throw new Error(`upgrades not bought: ${JSON.stringify(bank.up)}`);
  const d = newCampaign('Gen6', 0, 8301, false, bank.up); if (sqTop(d) !== SQ_GEN_MAX || d.gens.A !== 6 || sqMaxRank(d) !== 8 || sqStatCap(d) !== 12) throw new Error(`a run should start with the caps raised: top ${sqTop(d)}, start ${d.gens.A}, level ${sqMaxRank(d)}, stat ${sqStatCap(d)}`);
  const e = newCampaign('Gen3', 0, 8302, false, { sqgen: 1 }); e.funds = 1e6; e.gens.A = 3; if (startResearch(e, 'A')) throw new Error('Gen 4 research should open with the line'); e.research = null; e.gens.A = 4; if (!startResearch(e, 'A')) throw new Error('Gen 5 should still be shut at line level 1');
  // a squad past level 5, in and after battle
  const sq = d.squads[0]; sq.xp = SRX[SRX.length - 1] + 1; d.rep = 6; genBoard(d); const m = d.board.find(x => x.type === 'assault') ?? d.board[1];
  const setup = buildSetup(d, m, { squads: [sq.id], heroes: [] }); if (setup.armies[0].squads[0].maxRank !== 8) throw new Error('the squad should carry its level limit into battle');
  const plain = newCampaign('Plain', 0, 8303, false); const p0 = buildSetup(plain, (genBoard(plain), plain.board[1]), { squads: [plain.squads[0].id], heroes: [] }); if (p0.armies[0].squads[0].maxRank !== 5) throw new Error('without the upgrade squads stop at level 5');
  if (WR.sqTop[2] !== 3 || WR.sqTop[3] < 4) throw new Error('enemy squads pass Gen 3 only from war level 3');
  console.log(`directive: follows the mission by default, overrides it when chosen, salvage aside; squads: Gen ${sqTop(d)} and level ${sqMaxRank(d)} (stats ${sqStatCap(d)}) with everything bought; enemy squads top out at Gen ${WR.sqTop.join('/')} by war level`);
}

/* ---------- Beyond the limit reaches every way a pilot grows ---------- */
{
  const c = newCampaign('Cap', 0, 8400, false, { cap: 4 }); c.pending.push({ squadId: c.squads[0].id, name: 'Kit Arden', path: 'ace', lineage: 'general' }); c.funds = 1e6; promote(c, c.pending[0], 'new');
  const h = c.heroes[0]; h.pilot.rank = 5; h.pilot.stats = { re: 12, pi: 12, sh: 12, me: 12, en: 12, co: 12 }; h.pilot.points = 6;
  h.pilot.points = 8; for (let i = 0; i < 6; i++) if (spendPoint(h, 'pi', c)) throw new Error('a Legend of yours (14) with Beyond the limit 4 should reach 18');
  if (h.pilot.stats.pi !== 18 || !spendPoint(h, 'pi', c)) throw new Error('and stop at 18');
  c.rep = 6; genBoard(c); const m = c.board.find(x => x.type === 'assault') ?? c.board[1]; const s = buildSetup(c, m, { squads: [], heroes: [h.id] });
  if (s.armies[0].heroes[0].over !== 4) throw new Error('the limit should go into battle');
  console.log(`stat limit: a Legend with Beyond the limit 4 reaches ${h.pilot.stats.pi}`);
}

/* ---------- Legends' Arena: N legends against N History Aces, every move used, bonds apply ---------- */
{
  const st = (k: number) => ({ re: k, pi: k, sh: k, me: k, en: k, co: 6 });
  const lives = [{ id: 'A0', name: 'Arena Lead', title: 'x', how: 'won', week: 10, nature: 'ice', talents: {}, story: [], kills: 0, missions: 0, life: 1, commander: 'C',
    pilot: { rank: 5, stats: st(18), lineage: 'multilock', gen: 10, parts: { head: 3, gen: 3, legs: 3, bp: 'vol', w1: 'rifle', w1t: 3, w2: 'saber', w2t: 3 } },
    aces: [{ name: 'Arena Wing', rank: 5, lineage: 'blade', gen: 10, stats: st(18), parts: { head: 3, gen: 3, legs: 3, bp: 'swd', w1: 'claw', w1t: 3, w2: 'mg', w2t: 3 } }] }] as unknown as Life[];
  if (!bondsOf(['ghost', 'mask']).length) throw new Error('the White Ghost and the Crimson Mask should share a bond');
  let used = 0, legWins = 0;
  for (const l of LEGENDS) {
    const { setup } = arenaSetup(lives, [l.id], ['A0:lead'], 50 + used); setup.fx = false; setup.skipDeploy = true; setup.cmdAI = [true, true];
    const G = createBattle(setup); let k = 0; while (!G.over && k++ < 16 * 400) step(G);
    if (!G.over) throw new Error(`${l.name}'s fight never ended`);
    if (G.U.some(u => u.type === 'ship')) throw new Error('the arena has no ships');
    if (G.msgs.some(m => m.s === `${l.name}: ${l.call}`)) used++;
    if (result(G).outcome === 'lose') legWins++;
  }
  if (used < LEGENDS.length - 2) throw new Error(`most legends should use their move: ${used} of ${LEGENDS.length}`);
  const b = arenaSetup(lives, ['ghost', 'mask'], ['A0:lead', 'A0:Arena Wing'], 7).setup, leg = b.armies[1].heroes[0].legend!;
  if (leg.att !== 2 || leg.def !== 1) throw new Error('a bond should reach the legends in it');
  console.log(`arena: ${used} of ${LEGENDS.length} legends used their move; legends won ${legWins} of ${LEGENDS.length} one-on-one against a Gen 10 ace with 18 in every stat`);
}

/* ---------- kinds of human: picked for the main character, random for others, specialties in battle ---------- */
{
  const c = newCampaign('Types', 0, 9100, false, { ty3: 1, sp3: 2 }); newLead(c, 'Ama Rho', 'A', 'ice', 'eye', undefined, 3);
  if (c.lead!.type !== 3) throw new Error('the main character should be the type picked');
  const others = Array.from({ length: 60 }, (_, i) => newPilot(c, `P${i}`, 1, { re: 5, pi: 5, sh: 5, me: 5, en: 5, co: 3 }).human ?? 0);
  if (Math.max(...others) > 4 || !others.includes(4)) throw new Error(`other pilots: up to one type above the main character, now and then: ${Math.max(...others)}`);
  const nat = newPilot(c, 'Nat', 4, { re: 5, pi: 5, sh: 5, me: 5, en: 5, co: 3 }); nat.human = 0; nat.hl = 1; let got = 0; for (let i = 0; i < 8; i++) got += grit(nat, 1);
  if (got !== 2) throw new Error(`a Natural's grit: 8 points should bring 2 more, got ${got}`);
  const lives = [{ id: 'T0', name: 'Type Lead', title: 'x', how: 'won', week: 1, nature: 'ice', talents: {}, story: [], kills: 0, missions: 0, life: 1, commander: 'C', pilot: { rank: 5, stats: { re: 12, pi: 18, sh: 12, me: 12, en: 12, co: 6 }, lineage: 'multilock', gen: 10, parts: { head: 3, gen: 3, legs: 3, bp: 'drn', w1: 'rifle', w1t: 3, w2: 'saber', w2t: 3 }, human: 3, hl: 3 }, aces: [] }] as unknown as Life[];
  const { setup } = arenaSetup(lives, ['beast'], ['T0:lead'], 9); setup.fx = false; setup.skipDeploy = true; setup.cmdAI = [true, true];
  const G = createBattle(setup); let k = 0, took = false; while (!G.over && k++ < 16 * 300) { step(G); took ||= G.msgs.some(m => m.s.includes('took over')); }
  if (!took) throw new Error('the Destroy Beast should take over pods');
  console.log(`types: main character picked, others up to one above (${others.filter(x => x === 4).length} of 60 one above), Natural grit 8 → 10 points, pods taken over in the arena`);
}

/* ---------- an ace's hands: two guns at once, a two-handed gun for far or armoured targets, the best blade up close, a great sword cuts several suits ---------- */
{
  const c = newCampaign('Hands', 0, 9200, false); const h = newHero(c, 'Hand Test', 5, { re: 14, pi: 14, sh: 14, me: 14, en: 14, co: 6 }, 'general', '#fff', false);
  h.suit.gen = 4; Object.assign(h.suit.parts, { head: 3, gen: 3, legs: 3, w1: 'rifle', w1t: 1, w2: 'mg', w2t: 1, wm: 'gsw', wmt: 1, bp: '' });
  const sp = suitSpec(h.pilot, h.suit); if (sp.hands !== 3 || sp.weapons[2].id !== 'gsw') throw new Error('the melee slot should be the third hand weapon');
  const plain = newHero(c, 'Plain Test', 5, { re: 10, pi: 10, sh: 10, me: 10, en: 10, co: 6 }, 'general', '#fff', false); if (suitSpec(plain.pilot, plain.suit).weapons.every(w => w.id !== 'knife')) throw new Error('every suit carries a knife');
  const foe: SquadDef = { ref: 'sq', name: 'Target', variant: 'M', suits: 5, rank: 3, ai: true, aggr: 2, x: 270, y: 300 } as SquadDef;
  const G = createBattle({ seed: 3, terrain: genTerrain(3, false), type: 'assault', armies: [{ ship: false, squads: [], heroes: [{ ...heroDef(h), ai: true, x: 200, y: 300 }] }, { ship: false, squads: [foe], heroes: [] }], fx: false, skipDeploy: true, cmdAI: [true, true] });
  const a = G.U.find(u => u.type === 'hero')!; let both = false, sword = false;
  for (let k = 0; k < 16 * 40 && !G.over; k++) { step(G); if (a.inHand.length === 2) both = true; if (a.inHand[0]?.w.id === 'gsw') sword = true; }
  if (!both || !sword) throw new Error(`hands: two guns at once ${both}, great sword up close ${sword}`);
  console.log('hands: two guns fire together at range, the great sword comes out up close');
}

// Two-handed weapons: one a suit, and it takes the second hand. Gen 8+ suit traits: 1, 2, 3, drawn again for money once a week.
import { rollTraits as rollTr, fixHands as fixH, handTied as tied } from '../src/campaign/actions';
import { suitTraits as sTraits, suitSpec as sSpec, give as giveIt } from '../src/campaign/state';
import { traitCount as tCount, TRAIT_ROLL as TROLL } from '../src/core/config';
{
  const c = newCampaign('Hands', 0, 4242, true); const h = c.heroes[0]; h.suit.gen = 4; h.pilot.stats.pi = 14;
  giveIt(c, 'w_gsw_2'); giveIt(c, 'w_gsw_2');
  if (setPart(c, h, 'w2', 'mg:1')) throw new Error('a machine gun should go in the second hand');
  const e1 = setPart(c, h, 'w1', 'gsw:2'); if (e1 || h.suit.parts.w2 || !tied(h)) throw new Error(`a great sword in the main hand should free the second hand: ${e1} w2=${h.suit.parts.w2}`);
  if (!setPart(c, h, 'w2', 'rifle:1')) throw new Error('nothing should go in the second hand beside a two-handed main weapon');
  if (!setPart(c, h, 'wm', 'gsw:2')) throw new Error('only one two-handed weapon a suit');
  if (partOptions(c, h, 'wm').some(o => o.v.startsWith('gsw'))) throw new Error('the melee slot should not offer a second great sword');
  // an old save with three great swords is cleaned up
  Object.assign(h.suit.parts, { w1: 'gsw', w1t: 2, w2: 'gsw', w2t: 2, wm: 'gsw', wmt: 2 }); fixH(c); if (h.suit.parts.w2 || h.suit.parts.wm === 'gsw') throw new Error(`extra two-handed weapons should come off: ${JSON.stringify(h.suit.parts)}`);
  // traits
  for (const g of [7, 8, 9, 10]) { h.suit.gen = g; h.suit.traits = undefined; const t = sTraits(h.pilot, h.suit); if (t.length !== tCount(g) || new Set(t).size !== t.length) throw new Error(`Gen ${g} should carry ${tCount(g)} different traits: ${t}`); if (sTraits(h.pilot, h.suit).join() !== t.join()) throw new Error('the traits should stay the same until drawn again'); }
  c.funds = 200000; const before = [...h.suit.traits!], f0 = c.funds; if (rollTr(c, h)) throw new Error('a Gen 10 suit should be able to draw its traits again');
  if (c.funds !== f0 - TROLL * 3 || !rollTr(c, h)) throw new Error('a redraw should cost money and work once a week');
  h.suit.traits = ['layered', 'light', 'sensors']; const sp = sSpec(h.pilot, h.suit); h.suit.traits = ['vernier', 'coolant', 'quick']; const sp2 = sSpec(h.pilot, h.suit);
  if (sp.arm !== sp2.arm + 3 || sp.mob !== sp2.mob + 2 || sp.sight <= sp2.sight) throw new Error('Layered armour, Lightweight frame and Long-range sensors should show in the suit');
  h.suit.traits = ['grip', 'light', 'sensors']; if (tied(h) || setPart(c, h, 'w2', 'rifle:1')) throw new Error('with a heavy grip a two-handed main weapon should leave the second hand free');
  console.log(`two-handed: one a suit, the second hand closed; suit traits: Gen 8-10 carry 1-3, redraw once a week (was ${before.join(', ')})`);
}

// The shop's weapon research: parts from wrecks, sold to its workshop, put Mk II and Mk III on sale for good.
import { genBoard as gb2, buildSetup as bs2 } from '../src/campaign/missions';
import { applyResult as ar2 } from '../src/campaign/postbattle';
import { WRES as WRS } from '../src/core/config';
{
  const c = newCampaign('Lab', 0, 9191, true); c.wres = {}; gb2(c);
  if (c.shop.some(s => s.id === 'w_snp_2')) c.shop = c.shop.filter(s => s.id !== 'w_snp_2');
  let parts = 0;
  for (let i = 0; i < 8 && parts === 0; i++) {
    const m = c.board.filter(x => x.type === 'assault' || x.type === 'hold' || x.type === 'capture').sort((a, b) => a.diff - b.diff)[0] ?? c.board[0];
    const set = bs2(c, m, { squads: c.squads.map(s => s.id), heroes: c.heroes.map(h => h.id) }); set.fx = false; set.cmdAI = [true, true]; set.skipDeploy = true;
    const G = createBattle(set); let k = 0; while (!G.over && k++ < 20 * 60 * 21) step(G);
    ar2(c, m, result(G)); parts = Object.keys(c.inv).filter(x => x.startsWith('wp_')).reduce((n, x) => n + c.inv[x], 0);
    for (const s of c.squads) s.suits = 5;
  }
  if (!parts) throw new Error('won battles should leave weapon parts from destroyed enemy suits');
  c.wres = { snp: WRS.mk2 }; gb2(c); if (!c.shop.some(s => s.id === 'w_snp_2') || c.shop.some(s => s.id === 'w_snp_3')) throw new Error('a weapon researched to Mk II should be on sale every week, and not its Mk III yet');
  c.wres = { snp: WRS.mk3, gsw: WRS.mk3 }; gb2(c); if (!c.shop.some(s => s.id === 'w_snp_3')) throw new Error('Mk III should be on sale once researched');
  if (c.shop.some(s => s.id.startsWith('w_gsw')) !== (genCeil(c) >= 4)) throw new Error('a great sword is only on sale once Gen 4 is open');
  console.log(`weapon research: ${parts} parts picked up; Mk II at ${WRS.mk2} parts and Mk III at ${WRS.mk3} put them on sale every week`);
}

// Part damage: a pilot who disables breaks arms and legs and makes enemies give up; one who kills leaves no one to surrender.
{
  const c = newCampaign('Parts', 0, 777, false);
  const go = (intent: 'disable' | 'kill', fan: boolean) => {
    const h = newHero(c, 'Ace', 5, { re: 16, pi: 14, sh: 18, me: 14, en: 14, co: 6 }, 'general', '#fff', false); h.suit.gen = 5; Object.assign(h.suit.parts, { head: 3, gen: 3, legs: 3, w1: 'rifle', w1t: 3, w2: 'mg', w2t: 2 });
    const t = newHero(c, 'Foe', 5, { re: 12, pi: 12, sh: 12, me: 12, en: 12, co: 6 }, 'general', '#f00', false); t.suit.gen = 5; Object.assign(t.suit.parts, { head: 3, gen: 3, legs: 3, w1: 'rifle', w1t: 3, w2: 'mg', w2t: 2 });
    const sq = [0, 1].map(i => ({ ref: 'e' + i, name: 'S' + i, variant: 'A', suits: 5, rank: 1, ai: true, aggr: 1, elite: null, gains: [], xp: 0, gen: 1 }) as any);
    let surr = 0, blew = 0, broke = 0;
    for (const seed of [1, 2, 3, 4]) {
      const G = createBattle({ seed, terrain: genTerrain(seed, false), type: 'assault', armies: [{ ship: false, squads: [], heroes: [{ ...heroDef(h), ai: true, x: 300, y: 300, intent }] }, { ship: false, squads: sq, heroes: [{ ...heroDef(t), ai: true, x: 420, y: 300, fanatic: fan }] }], fx: false, arena: true, skipDeploy: true, cmdAI: [true, true] });
      for (let k = 0; k < 120 * 60 && !G.over; k++) step(G);
      const e = G.U.filter(u => u.side === 1 && (u.type === 'hero' || u.type === 'sq')); surr += e.filter(u => u.surr).length; blew += e.filter(u => u.blew).length; broke += e.find(u => u.type === 'hero')!.broke.size;
    }
    return { surr, blew, broke };
  };
  const dis = go('disable', false), kil = go('kill', false), fan = go('disable', true);
  if (!dis.surr || !dis.broke) throw new Error(`a disabling pilot should break parts and make enemies surrender: ${JSON.stringify(dis)}`);
  if (kil.surr || kil.broke) throw new Error(`a pilot who goes for the kill should leave nobody to surrender: ${JSON.stringify(kil)}`);
  if (!fan.blew) throw new Error(`a fanatical enemy ace with nothing left should blow itself up: ${JSON.stringify(fan)}`);
  console.log(`part damage: disabling broke ${dis.broke} parts and took ${dis.surr} surrenders in 4 battles; killing took none; fanatics blew up ${fan.blew} times`);
}

// ---------- story script: reasons for battles, no line twice in a run ----------
{
  const { storyOf, pickLine, use } = await import('../src/story/deck');
  const { genBoard } = await import('../src/campaign/missions');
  const { SCRIPT } = await import('../src/story/script');
  const ids = Object.values(SCRIPT).flat().map(l => l.id);
  if (new Set(ids).size !== ids.length || ids.length < 500) throw new Error(`story script: ${ids.length} lines, ids must be unique`);
  const c = newCampaign('Story', 0, 4242); genBoard(c);
  const rs = c.board.filter(m => m.type !== 'scrap').map(m => m.reasonId);
  if (rs.some(x => !x) || new Set(rs).size !== rs.length) throw new Error(`every contract needs its own reason: ${JSON.stringify(rs)}`);
  const got = new Set<string>();
  for (let k = 0; k < 3; k++) { const p = pickLine(c, 'why.assault', { premise: storyOf(c).premise, lean: 'neutral', ship: 'ok' }, { sector: 'A-1' }, new RNG(k)); if (!p || got.has(p.id)) throw new Error('a story line came twice in one run'); got.add(p.id); use(c, p.id); }
  { // a played contract writes its aftermath into the report
    const c2 = newCampaign('Story2', 0, 777); genBoard(c2); const pick = c2.board.find(m => m.type !== 'scrap')!;
    const setup = buildSetup(c2, pick, { squads: c2.squads.map(s => s.id), heroes: [] }); setup.fx = false; setup.cmdAI = [true, true]; setup.skipDeploy = true; for (const q of setup.armies[0].squads) q.ai = true;
    const G = createBattle(setup); let n = 0; while (!G.over && n++ < 20 * 60 * 21) step(G);
    const rep = applyResult(c2, pick, result(G)), af = rep.sections.find(x => x.h === 'Aftermath');
    if (!af?.lines.length || af.lines.some(l => /\{\w+\}/.test(l)) || !storyOf(c2).used.includes(pick.reasonId!)) throw new Error(`a played contract should have an aftermath and use its reason: ${JSON.stringify(af)}`);
  }
  { const c3 = newCampaign('Story3', 0, 31); const st = storyOf(c3); st.foe = 'Iron Pact'; st.ours = 'Pell Concord';
    const p = pickLine(c3, 'why.assault', { premise: 'proxy', lean: 'neutral', ship: 'ok' }, { sector: 'B-2' }, new RNG(3), { avoid: [] });
    const all = Array.from({ length: 12 }, (_, k) => pickLine(c3, 'why.capture', { premise: 'water' }, { sector: 'B-2' }, new RNG(k))?.text ?? '').join(' ');
    if (!p || /Crimson League|Northern Accord/.test(p.text + all) || !/Iron Pact|Pell Concord/.test(p.text + all)) throw new Error(`typed side names should replace the usual ones: ${p?.text}`); }
  console.log(`story: ${ids.length} lines; premise ${storyOf(c).premise}; ${rs.length} contracts each with their own reason`);
}

// ---------- the one big turn: offered on a self-destruct or by contract 7, then the path holds ----------
{
  const { turnCheck, takePath, leadIntent } = await import('../src/campaign/life');
  const c = newCampaign('Turn', 0, 99); genBoard(c); newLead(c, 'Lena Andrew', 'A', 'heart', 'quick');
  const L = c.lead!; L.id = ''; const sqId = L.squad!;
  const base = { outcome: 'win', why: '', t: 60, units: [{ ref: sqId, side: 0, type: 'sq', name: 'X', rec: {} }, { ref: 'h2', side: 0, type: 'hero', name: 'Bram Cho' }], duels: [], banked: [], score: [0, 0], shipLost: [false, false] } as unknown as BattleResult;
  turnCheck(c, base); if (c.picks?.some(p => p.kind === 'turn')) throw new Error('no turn without its moment before contract 7');
  turnCheck(c, { ...base, turn: { by: sqId, enemy: 'Juno Sato', hit: 'Bram Cho' } });
  const i = (c.picks ?? []).findIndex(p => p.kind === 'turn'); if (i < 0) throw new Error('a disabled enemy blowing up near a teammate should offer the turn');
  const before = L.story?.length ?? 0;
  if (takePath(c, i, 'kill') || L.path !== 'kill' || leadIntent(c) !== 'kill' || (L.story?.length ?? 0) < before + 2) throw new Error('taking the kill path should lock it and write the story');
  turnCheck(c, { ...base, turn: { by: sqId, enemy: 'Juno Sato', hit: 'Bram Cho' } }); if (c.picks?.some(p => p.kind === 'turn')) throw new Error('the turn comes once in a life');
  const c2 = newCampaign('Turn2', 0, 98); genBoard(c2); newLead(c2, 'Kai Morrow', 'A', 'fire', 'quick'); c2.run = { done: 7, len: 10, won: 5 };
  turnCheck(c2, base); if (!c2.picks?.some(p => p.kind === 'turn' && p.ev === 'fallback')) throw new Error('by contract 7 the fallback should force the question');
  // the fuse-cutter: what they disable can no longer blow itself up
  const h = newHero(c, 'Ace', 5, { re: 16, pi: 14, sh: 18, me: 14, en: 14, co: 6 }, 'general', '#fff', false); h.suit.gen = 5; Object.assign(h.suit.parts, { head: 3, gen: 3, legs: 3, w1: 'rifle', w1t: 3, w2: 'mg', w2t: 2 });
  const t = newHero(c, 'Foe', 5, { re: 12, pi: 12, sh: 12, me: 12, en: 12, co: 6 }, 'general', '#f00', false); t.suit.gen = 5; Object.assign(t.suit.parts, { head: 3, gen: 3, legs: 3, w1: 'rifle', w1t: 3, w2: 'mg', w2t: 2 });
  let blew = 0, surr = 0;
  for (const seed of [1, 2, 3, 4]) {
    const G = createBattle({ seed, terrain: genTerrain(seed, false), type: 'assault', armies: [{ ship: false, squads: [], heroes: [{ ...heroDef(h), ai: true, x: 300, y: 300, intent: 'disable', defuse: true }] }, { ship: false, squads: [], heroes: [{ ...heroDef(t), ai: true, x: 420, y: 300, fanatic: true }] }], fx: false, arena: true, skipDeploy: true, cmdAI: [true, true] });
    for (let k = 0; k < 120 * 60 && !G.over; k++) step(G);
    const e = G.U.find(u => u.side === 1 && u.type === 'hero')!; blew += +e.blew; surr += +e.surr;
  }
  if (blew) throw new Error(`a fuse-cutter's disabled enemies should not blow up: ${blew}`);
  console.log(`the turn: offered on the moment or by contract 7, once; fuse-cutter took ${surr} fanatics alive in 4 duels, none blew up`);
}

// ---------- the main villain: locked after contract 3, a zealot by contract 5, always in the final battle ----------
{
  const { villainAfter, villainOf, finalTalk } = await import('../src/story/villain');
  const c = newCampaign('Vil', 0, 515); genBoard(c); newLead(c, 'Lena Andrew', 'A', 'ice', 'quick');
  const sq = c.lead!.squad!, res = (units: any[]) => ({ outcome: 'win', why: '', t: 60, units, duels: [], banked: [], score: [0, 0], shipLost: [false, false] }) as unknown as BattleResult;
  const foe = newHero(c, 'Juno Sato', 4, { re: 9, pi: 9, sh: 9, me: 9, en: 9, co: 5 }, 'general', '#f00', true); c.rivals.push(foe);
  const m = c.board.find(x => x.type !== 'scrap')!;
  c.run = { done: 1, len: 10, won: 1 };
  villainAfter(c, m, res([{ ref: sq, side: 0, type: 'sq', name: 'X' }, { ref: foe.id, side: 1, type: 'hero', name: 'Juno Sato' }]));
  villainAfter(c, m, res([{ ref: sq, side: 0, type: 'sq', name: 'X' }, { ref: foe.id, side: 1, type: 'hero', name: 'Juno Sato' }]));
  if (c.story?.vil) throw new Error('no villain before contract 3');
  c.run.done = 3; villainAfter(c, m, res([{ ref: sq, side: 0, type: 'sq', name: 'X' }]));
  if (c.story?.vil?.id !== foe.id || c.story.vil.arch !== 'mirror') throw new Error(`an ace who met the main character twice should become the villain: ${JSON.stringify(c.story?.vil)}`);
  const c2 = newCampaign('Vil2', 0, 516); genBoard(c2); newLead(c2, 'Kai Morrow', 'A', 'fire', 'quick'); c2.story!.villain = 'Corvin Hale'; c2.run = { done: 5, len: 10, won: 4 };
  villainAfter(c2, c2.board[0], res([]));
  const v2 = villainOf(c2); if (!v2 || c2.story?.vil?.arch !== 'zealot' || v2.pilot.name !== 'Corvin Hale') throw new Error('by contract 5 a zealot should take the field, with the name the player typed');
  c2.final = true; genBoard(c2); const fin = c2.board.find(x => x.final)!;
  if (!fin.rivals.includes(v2.id) || !finalTalk(c2)) throw new Error('the villain should fly in the final battle and speak before it');
  const lines = (c2.lead!.story ?? []).map(x => x.t).join(' | '); if (!lines.includes('Corvin Hale')) throw new Error(`the villain should enter the story: ${lines}`);
  console.log(`villain: a mirror after two clashes at contract 3; a zealot by contract 5; in the final battle; "${finalTalk(c2).slice(0, 60)}…"`);
}

// ---------- the fight review: the main character's moments are written down ----------
{
  const { fightReview } = await import('../src/campaign/life');
  let got = 0, lines = 0, sample = '';
  for (const seed of [11, 12, 13, 14]) {
    const c = newCampaign('Review', 0, seed); genBoard(c); newLead(c, 'Lena Andrew', 'M', 'fire', 'quick');
    const pick = c.board.find(m => m.type !== 'scrap')!;
    const setup = buildSetup(c, pick, { squads: c.squads.map(s => s.id), heroes: [] }); setup.fx = false; setup.cmdAI = [true, true]; setup.skipDeploy = true; for (const q of setup.armies[0].squads) q.ai = true;
    const G = createBattle(setup); let n = 0; while (!G.over && n++ < 20 * 60 * 21) step(G);
    const res = result(G), f = fightReview(c, pick, res);
    if (res.hl?.length) { got++; if (!f || !f.lines.length || f.lines.some(l => /\{\w+\}/.test(l))) throw new Error(`moments should become a review: ${JSON.stringify(res.hl)} ${JSON.stringify(f)}`); lines += f.lines.length; sample ||= f.lines[0]; }
  }
  if (!got) throw new Error('a melee squad with the main character in it should have a moment in 4 battles');
  console.log(`fight review: ${got} of 4 battles reviewed, ${lines} moments; "${sample.slice(0, 70)}…"`);
}

// ---------- three-way battles: two enemy armies fight each other unless they join up; objectives decide ----------
{
  const { objProgress } = await import('../src/sim/battle');
  const c = newCampaign('Three', 0, 7, true);
  const army = (tag: string): ArmyDef => ({ ship: true, heroes: [], squads: (['A', 'A', 'M', 'H', 'S', 'T'] as VarKey[]).map((v, i) => ({ ref: tag + i, name: tag + i, variant: v, suits: 5, rank: 1, ai: true, aggr: 1, elite: null, gains: [], xp: 0, gen: 1 }) as SquadDef) });
  const go = (coalition: boolean) => {
    const G = createBattle({ seed: 7, terrain: genTerrain(7, false), type: 'assault', armies: [{ ship: true, squads: [], heroes: [{ ...heroDef(c.heroes[0]), ai: true }] }, army('a')], third: army('b'), coalition, obj: { k: 'quota', n: 30 }, fx: false, skipDeploy: true, cmdAI: [true, true] });
    let cross = 0; for (let k = 0; k < 60 * 60 && !G.over; k++) step(G);
    for (const u of G.U) if (u.side) for (const [id] of u.lastHit) { const o = G.byId.get(id); if (o && o.side && o.side !== u.side) cross++; }
    return { G, cross };
  };
  const a = go(false), b = go(true);
  if (!a.cross) throw new Error('the two enemy armies should fight each other');
  if (b.cross) throw new Error('in a coalition the two enemy armies should not fight each other');
  if (!a.G.U.some(u => u.type === 'ship' && u.side === 2)) throw new Error('the second army should have its own mothership');
  const p = objProgress(a.G); if (p.need !== 30 || typeof p.done !== 'number') throw new Error('quota progress should count suits you destroyed');
  console.log(`three-way: the armies traded ${a.cross} hits apart and none in a coalition; quota ${p.done}/${p.need} after a minute`);
}

// ---------- the Arbiters: three aces, no squads, a main intervention and side missions, balance and hostility ----------
{
  const { arbStart, arbAfter, branch, ARB } = await import('../src/campaign/arbiter');
  const c = newCampaign('Arb', 0, 4040); arbStart(c, 'Lena Andrew', 'ice', 'quick', 0, undefined, (cc, k) => gainTalent(cc, k, true)); genBoard(c);
  if (c.squads.length || c.heroes.length !== ARB.aces || c.lead?.id !== c.heroes[0].id) throw new Error('the Arbiters start with three aces, the main character one of them, and no squads');
  const main = c.board.find(m => m.arbMain), sides = c.board.filter(m => m.arbT === 'A' || m.arbT === 'B');
  if (!main?.three || sides.length !== 2 || !c.board.some(m => !m.arbMain && m.three)) throw new Error(`board: one intervention, a strike on each bloc, a sabotage: ${JSON.stringify(c.board.map(m => [m.arbT, !!m.three, m.arbMain]))}`);
  const s = buildSetup(c, main, { squads: [], heroes: c.heroes.map(h => h.id) });
  if (!s.third || !s.obj || s.armies[0].squads.length) throw new Error('an intervention is a three-way battle with an objective');
  const side = sides.find(m => m.arbT === 'A')!, money: [string, number][] = [], lines: string[] = [], f0 = c.funds;
  arbAfter(c, side, { outcome: 'win', why: '', t: 60, units: [], duels: [], banked: [], score: [0, 0], shipLost: [false, false] } as unknown as BattleResult, money, lines);
  if (c.arb!.balance !== ARB.swing || c.funds !== f0 + ARB.stipend) throw new Error('hitting the first bloc should tip the balance towards the second, and the backers pay');
  c.arb!.hostility = ARB.coalAt; if (branch(c) !== 'coalition') throw new Error('high hostility ends in a coalition');
  c.arb!.hostility = 0; c.arb!.balance = 40; if (branch(c) !== 'hegemony') throw new Error('a lopsided balance ends in hegemony');
  c.arb!.balance = 10; if (branch(c) !== 'ceasefire') throw new Error('an even balance ends in a ceasefire');
  console.log(`arbiters: three aces, ${c.board.length} contracts on the board, balance and hostility pick the ending`);
}

// ---------- overdrive grows with the generation, Gen 7 to 10 ----------
{
  const { odOf } = await import('../src/core/config');
  const { useOverdrive } = await import('../src/sim/battle');
  const ts = [7, 8, 9, 10].map(g => odOf(g));
  if (!ts.every((x, i) => !i || (x.t > ts[i - 1].t && x.rof > ts[i - 1].rof && x.after < ts[i - 1].after && x.cd < ts[i - 1].cd))) throw new Error('each generation should run overdrive longer and harder, with a shorter after-effect');
  const c = newCampaign('OD', 0, 5, true), h = c.heroes[0]; h.suit.gen = 9;
  const G = createBattle({ seed: 5, terrain: genTerrain(5, false), type: 'assault', armies: [{ ship: false, squads: [], heroes: [{ ...heroDef(h), ai: false }] }, { ship: false, squads: [], heroes: [] }], fx: false, skipDeploy: true, cmdAI: [false, false], arena: true });
  const u = G.U.find(x => x.type === 'hero')!; useOverdrive(G, u);
  if (u.odT !== odOf(9).t || u.odCd !== odOf(9).cd) throw new Error(`a Gen 9 suit should run the Gen 9 overdrive: ${u.odT}`);
  console.log(`overdrive: ${ts.map((x, i) => `Gen ${7 + i} ${x.t}s ×${x.rof}`).join(', ')}`);
}

/* ---------- harder wars: better arms ---------- */
{
  const { lootMks, armTop, gearFor } = await import('../src/campaign/missions');
  const at = (L: number) => { const c = newCampaign('W', 0, 11, false, {}, L); return c; };
  const want: Record<number, number[][]> = { 0: [[2], [3], [3, 3]], 1: [[3], [3, 3], [3, 3, 3]], 2: [[3], [3, 3], [4, 3]], 4: [[3, 3], [4, 3], [5, 4]] };
  for (const [L, w] of Object.entries(want)) { const c = at(+L); const got = [0, 1, 2].map(t => lootMks(c, t)); if (JSON.stringify(got) !== JSON.stringify(w)) throw new Error(`war ${L} rewards: ${JSON.stringify(got)}`); }
  if (armTop(at(1)) !== 3 || armTop(at(2)) !== 4 || armTop(at(5)) !== 5) throw new Error('arms ceiling by war level');
  const c = at(3), g = gearFor(c, 6, new RNG(1)); if (!/^(bp_|w_)/.test(g)) throw new Error(`gen gear: ${g}`);
  console.log(`war arms: war 4 rewards ${JSON.stringify([0, 1, 2].map(t => lootMks(at(4), t)))}, Gen 6 gear ${g}`);
}

/* ---------- the five hand weapons of 27 Dec ---------- */
{
  const { WEAPONS: WP, GEAR_GEN: GG, HERO_WEAPONS: HW } = await import('../src/core/config');
  for (const [id, g] of [['sct', 0], ['lnc', 4], ['whp', 6], ['rlg', 7], ['twn', 8]] as const) if (!WP[id] || !HW.includes(id) || (GG[id] ?? 0) !== g) throw new Error(`weapon ${id}`);
  const c = newCampaign('W', 0, 3, false), mkh = (n: string, w1: string, gen: number) => { const h = newHero(c, n, 5, { re: 13, pi: 14, sh: 14, me: 14, en: 13, co: 6 } as any, 'general', '#fff', false); h.suit.gen = gen; Object.assign(h.suit.parts, { head: 2, gen: 3, legs: 2, w1, w1t: 3, w2: '', w2t: 1, wm: 'knife', wmt: 1, bp: '' }); return heroDef(h); };
  const duel = (w1: string, n: number, seed: number) => { const G = createBattle({ seed, terrain: { hills: [], forests: [], water: [], blds: [] }, type: 'skirmish', skipDeploy: true, cmdAI: [true, true], arena: true, armies: [{ ship: false, squads: [], heroes: [{ ...mkh('A', w1, 8), ai: true, x: 300, y: 300 }] }, { ship: false, squads: [], heroes: Array.from({ length: n }, (_, i) => ({ ...mkh('B' + i, 'rifle', 8), ref: 'b' + i, ai: true, x: 370, y: 280 + 40 * i })) }] } as any); for (let k = 0; k < 20 * 60 && !G.over; k++) step(G); return G.U.filter(u => u.side === 1); };
  const cut = [1, 2, 3, 4, 5, 6].reduce((a, s) => a + duel('whp', 1, s).reduce((x, u) => x + (u.broke.has('armR') ? 1 : 0), 0), 0); if (!cut) throw new Error('the heat whip never wrecked an arm');
  const both = [1, 2, 3].some(s => duel('twn', 2, s).every(u => u.hp < u.max)); if (!both) throw new Error('the twin beam rifle never hit both enemies');
  console.log(`new weapons: heat whip wrecked the right arm in ${cut} of 6 duels, twin beam rifle hit both enemies`);
}
