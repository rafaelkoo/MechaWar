// Checks the story script in two ways. Run: `npx tsx scripts/story-check.ts`
// 1. Chinese: every line, filled with real-looking names, must come out fully in Chinese.
// 2. Repetition: 10 runs in a row, 12 contracts each; shows when the reasons for battles start repeating.
(globalThis as { localStorage?: unknown }).localStorage = { getItem: () => 'zh', setItem() {} };
const { tr, forceLang, setNames, missed } = await import('../src/ui/i18n');
const { SCRIPT, SECTORS } = await import('../src/story/script');
const { fillIn, remember, storyOf, use } = await import('../src/story/deck');
const { newCampaign } = await import('../src/campaign/state');
const { genBoard } = await import('../src/campaign/missions');

forceLang('zh');
const vals = { name: 'Lena Andrew', villain: 'Petra Voss', enemy: 'Juno Sato', friend: 'Bram Cho', teammate: 'Wren Falk', teacher: 'Silas Ward', squad: 'Hale Novak', sector: 'C-3', foe: 'Crimson League', ours: 'Northern Accord', frame: 'Blade', weapon: 'Beam saber', time: '2:07' };
setNames([...SECTORS, ...Object.entries(vals).filter(([k]) => !['foe', 'ours', 'weapon', 'frame', 'time'].includes(k)).map(([, v]) => v), 'Iron Pact']);
let bad = 0, total = 0;
for (const [sec, lines] of Object.entries(SCRIPT)) for (const l of lines) {
  if (sec.startsWith('names.') || sec === 'titles') continue;
  for (const v of [vals, { ...vals, foe: 'Iron Pact' }]) {
    if (v !== vals && !/\{foe\}/.test(l.en)) continue;
    total++;
    const en = fillIn(l.en, v), zh = tr(en);
    if (/[a-z]{3,}/.test(zh.replace(/Lena Andrew|Petra Voss|Juno Sato|Bram Cho|Wren Falk|Silas Ward|Hale Novak|Iron Pact/g, ''))) { bad++; if (bad <= 8) console.log(`NOT CHINESE ${l.id}: ${zh.slice(0, 100)}`); }
  }
}
console.log(`chinese: ${total - bad} of ${total} lines come out in Chinese${missed.size ? '' : ''}`);

// repetition
let seen: string[] = [];
const firstRepeat: Record<string, number> = {}, shown: Record<string, Set<string>> = {};
for (let run = 1; run <= 10; run++) {
  const c = newCampaign('Check', 0, 1000 + run); storyOf(c).seen = [...seen];
  for (let k = 0; k < 12; k++) {
    genBoard(c);
    for (const m of c.board) if (m.reasonId) { const sec = m.reasonId.split('-')[0]; (shown[sec] ??= new Set()); }
    const opts = c.board.filter(m => m.type !== 'scrap' && m.reasonId), take = opts[(run * 7 + k * 3) % Math.max(1, opts.length)] ?? c.board[0];
    if (take.reasonId) {
      const sec = take.reasonId.split('-')[0];
      if (storyOf(c).used.includes(take.reasonId) || seen.includes(take.reasonId)) firstRepeat[sec] ??= run;
      use(c, take.reasonId);
    }
    c.week++;
  }
  seen = remember(seen, storyOf(c).used);
}
console.log('first run in which a taken contract repeats a reason seen in the last 60 lines:', JSON.stringify(firstRepeat));
