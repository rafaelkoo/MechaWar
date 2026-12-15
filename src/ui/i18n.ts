// Language switch. English is the source text everywhere in the code; this file turns what is on screen into Chinese.
// How it works: a piece of English text is reduced to a pattern — numbers become #, pilot/squad/mission names become @,
// game terms (weapons, ranks, frames…) become ~ — and the pattern is looked up in ZH (src/ui/zh.ts).
// Anything not found stays in English, so a missing line never breaks the game. `missed` lists those patterns.
import { FIRST, LAST } from '../campaign/state';
import { MISSION_A, MISSION_N, RULES, TERMS, ZH } from './zh';

export type Lang = 'en' | 'zh';
let lang: Lang = 'en', names: string[] = [], re: RegExp | null = null;
const memo = new Map<string, string>();
export const missed = new Set<string>();
export const getLang = () => lang;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const termKeys = Object.keys(TERMS).sort((a, b) => b.length - a.length);
function build() {
  const nm = [...new Set(names.filter(n => n && n.length > 1 && !(n in TERMS) && n !== 'Your' && n !== 'Enemy'))].sort((a, b) => b.length - a.length).map(esc);
  // Order matters: a full name the campaign knows, then a first and last name from the lists, then a known single word, then a bare first name.
  const full = nm.filter(n => n.includes(' ')), one = nm.filter(n => !n.includes(' '));
  re = new RegExp(`(Operation [A-Z][a-z]+ [A-Z][a-z]+)|(?<![A-Za-z])(${full.length ? full.join('|') + '|' : ''}(?:${FIRST.join('|')}) (?:${LAST.join('|')})${one.length ? '|' + one.join('|') : ''}|(?:${FIRST.join('|')}))(?![A-Za-z])|(?<![A-Za-z])(${termKeys.map(esc).join('|')})(?![A-Za-z])|(\\d+(?:,\\d{3})*(?:\\.\\d+)?)`, 'g');
  memo.clear();
}
/** Proper names that must be left alone (pilots, squads, the commander). Call whenever they may have changed. */
export function setNames(list: string[]) {
  const next = [...new Set(list.flatMap(n => (n ? [n, n.split(' ')[0]] : [])))];
  if (next.length === names.length && next.every(n => names.includes(n))) return;
  names = next; build();
}
function fill(v: string, T: Record<string, string[]>): string {
  const i: Record<string, number> = { '#': 0, '@': 0, '~': 0 };
  return v.replace(/([#@~])(\d)?/g, (_, c: string, n?: string) => T[c][n ? +n - 1 : i[c]++] ?? '');
}
const CJK = /[　-鿿＀-￯]$/;
function join(parts: string[], sep: string): string {
  let out = parts[0];
  for (let k = 1; k < parts.length; k++) out += (sep === ' ' && CJK.test(out) ? '' : sep) + parts[k];
  return out;
}
/** Cut into sentences (or, with `colon`, into "head:" and the rest), never inside brackets. */
function cut(s: string, colon: boolean): string[] {
  const out: string[] = []; let d = 0, from = 0;
  for (let i = 0; i < s.length - 1; i++) {
    const c = s[i]; if (c === '(') d++; else if (c === ')') d--;
    if (d === 0 && (colon ? c === ':' : c === '.' || c === '!' || c === '?') && s[i + 1] === ' ') { out.push(s.slice(from, i + 1)); from = i + 2; if (colon) break; }
  }
  out.push(s.slice(from));
  return out.filter(x => x.trim());
}
function core(s: string, quiet = false): string {
  if (!/[A-Za-z]/.test(s) || /^[A-Z]$/.test(s) || /[\u4e00-\u9fff]/.test(s)) return s; // nothing to do, or already Chinese
  const hit = memo.get(s); if (hit !== undefined) return hit;
  let out = ZH[s];
  if (out === undefined) for (const [rx, fn] of RULES) { const m = rx.exec(s); if (m) { out = fn(m, core); break; } }
  if (out === undefined) {
    const T: Record<string, string[]> = { '#': [], '@': [], '~': [] };
    const k = s.replace(re!, (m, op?: string, nm?: string, term?: string) => {
      if (op) { const [, a, n] = op.split(' '); T['@'].push(MISSION_A[a] && MISSION_N[n] ? `「${MISSION_A[a]}${MISSION_N[n]}」作戰` : op); return '@'; }
      if (nm) { T['@'].push(nm); return '@'; }
      if (term) { T['~'].push(TERMS[term]); return '~'; }
      T['#'].push(m); return '#';
    });
    // also accept the same line with a capital first letter or a full stop added ("you held the line" / "You held the line.")
    const dot = k.endsWith('.'), bare = dot ? k.slice(0, -1) : k, low = bare[0].toLowerCase() + bare.slice(1);
    const v = ZH[k] ?? ZH[bare] ?? ZH[low] ?? ZH[low + '.'];
    if (v !== undefined) out = fill(v, T) + (dot && ZH[k] === undefined && ZH[low + '.'] === undefined ? '。' : '');
    else if (!/[A-Za-z]/.test(k)) { out = fill(k, T); if (/[\u4e00-\u9fff]/.test(out)) out = out.replace(/\.$/, '。').replace(/, /g, '、'); } // nothing but names, terms and numbers
    else {
      for (const sep of [' · ', ' — ', ' | ']) if (out === undefined && s.includes(sep)) { const p = s.split(sep), q = p.map(x => core(x)); if (q.some((x, j) => x !== p[j])) out = q.join(sep); }
      if (out === undefined) { const p = cut(s, false); if (p.length > 1) { const q = p.map(x => core(x)); if (q.some((x, j) => x !== p[j])) out = join(q, ' '); } }
      // "Head: rest" and comma lists are a fallback: the pieces are tried quietly, and the whole line is reported if any piece has no Chinese
      const soft = (p: string[], glue: (q: string[]) => string) => { const q = p.map(x => core(x, true)); if (q.some((x, j) => x === p[j] && /[A-Za-z]/.test(x.replace(re!, '')))) { if (!quiet) missed.add(k); } if (q.some((x, j) => x !== p[j])) out = glue(q); };
      if (out === undefined) { const p = cut(s, true); if (p.length > 1) soft(p, q => join(q, ' ')); }
      if (out === undefined && s.includes(', ') && !/[()]/.test(s)) soft(s.split(', '), q => q.join('，'));
      if (out === undefined) { out = s; if (!quiet && /[A-Za-z]{2}/.test(k) && (/[a-z]/.test(k) || k.length > 4)) missed.add(k); }
    }
  }
  memo.set(s, out);
  return out;
}
/** Translate one piece of text (used directly for text drawn on the battle canvas). */
export function tr(s: string): string {
  if (lang === 'en' || !s) return s;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s)!;
  return m[2] ? m[1] + core(m[2]) + m[3] : s;
}
const SKIP = new Set(['TEXTAREA', 'SCRIPT', 'STYLE']), ATTRS = ['title', 'placeholder', 'aria-label'];
function walk(n: Node) {
  if (n.nodeType === 3) { const v = n.nodeValue || '', t = tr(v); if (t !== v) n.nodeValue = t; return; }
  if (n.nodeType !== 1 || SKIP.has((n as Element).tagName)) return;
  const el = n as Element;
  for (const a of ATTRS) { const v = el.getAttribute(a); if (v) { const t = tr(v); if (t !== v) el.setAttribute(a, t); } }
  for (let c = n.firstChild; c; c = c.nextSibling) walk(c);
}
let host: HTMLElement | null = null;
/** Start translating everything that appears inside `root`, now and later. */
export function initI18n(root: HTMLElement) {
  host = root; build();
  try { const s = localStorage.getItem('mechawar.lang'); lang = s === 'zh' || s === 'en' ? s : /^zh/i.test(navigator.language) ? 'zh' : 'en'; } catch { lang = 'en'; }
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant-HK' : 'en';
  new MutationObserver(list => {
    if (lang === 'en') return;
    for (const m of list) { if (m.type === 'childList') m.addedNodes.forEach(walk); else walk(m.target); }
  }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  (window as unknown as { i18nMissed: Set<string> }).i18nMissed = missed;
}
/** Switch language and remember it. The caller re-draws the screen afterwards. */
export function toggleLang() {
  lang = lang === 'zh' ? 'en' : 'zh';
  try { localStorage.setItem('mechawar.lang', lang); } catch { /* not remembered */ }
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant-HK' : 'en';
  if (host && lang === 'zh') walk(host);
}
/** For tests: translate without a browser. */
export function forceLang(l: Lang) { lang = l; if (!re) build(); }
