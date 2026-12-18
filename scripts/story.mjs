// Turns STORY_SCRIPT.md (Rafael's story script) into src/story/script.json, which the game loads.
// Run `npm run story` after changing the script. Format: `## section`, then entries
// `- id: x | tag: value | tag: value` followed by `en:`, `zh:` and optional `cond:` lines.
import { readFileSync, writeFileSync } from 'node:fs';

const src = readFileSync(new URL('../STORY_SCRIPT.md', import.meta.url), 'utf8');
const out = {}, ids = new Set(), problems = [];
let sec = null, cur = null;
const done = () => {
  if (!cur) return;
  if (!cur.en || !cur.zh) problems.push(`${cur.id}: missing ${cur.en ? 'zh' : 'en'}`);
  // a line wrapped in quotes as a whole (both languages) is a quoted string, not dialogue
  if (cur.en.startsWith('"') && cur.en.endsWith('"') && cur.zh.startsWith('"') && cur.zh.endsWith('"')) { cur.en = cur.en.slice(1, -1); cur.zh = cur.zh.slice(1, -1); }
  (out[sec] ??= []).push(cur); cur = null;
};
for (const raw of src.split(/\r?\n/)) {
  const ln = raw.trim();
  if (ln.startsWith('## ')) { done(); sec = ln.slice(3).trim(); continue; }
  const m = /^- id:\s*(.+)$/.exec(ln);
  if (m) {
    done();
    const [id, ...tags] = m[1].split('|').map(x => x.trim());
    if (ids.has(id)) problems.push(`duplicate id ${id}`); ids.add(id);
    cur = { id, tags: {}, en: '', zh: '' };
    for (const t of tags) { const i = t.indexOf(':'); if (i > 0) cur.tags[t.slice(0, i).trim()] = t.slice(i + 1).trim(); }
    continue;
  }
  if (!cur) continue;
  const f = /^(en|zh|cond):\s*(.*)$/.exec(ln);
  if (f) cur[f[1]] = f[2].trim();
}
done();
writeFileSync(new URL('../src/story/script.json', import.meta.url), JSON.stringify(out));
const n = Object.values(out).reduce((a, l) => a + l.length, 0);
console.log(`story: ${n} lines in ${Object.keys(out).length} sections` + (problems.length ? `\n${problems.join('\n')}` : ''));
if (problems.length) process.exitCode = 1;
