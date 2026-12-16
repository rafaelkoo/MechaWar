// 2D Hangar, Portrait & Gear art hook. Any image dropped into src/assets/hangar/, src/assets/portraits/,
// or src/assets/gear/ is picked up here by file name. Missing images fall back cleanly without breaking the UI.
const hangarFiles = import.meta.glob('../assets/hangar/*.{png,webp,svg,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const portraitFiles = import.meta.glob('../assets/portraits/*.{png,webp,svg,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const gearFiles = import.meta.glob('../assets/gear/*.{png,webp,svg,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

function toMap(files: Record<string, string>): Map<string, string> {
  const m = new Map<string, string>();
  for (const [path, url] of Object.entries(files)) {
    const name = path.split('/').pop()!.replace(/\.\w+$/, '').toLowerCase();
    m.set(name, url);
  }
  return m;
}

const hangars = toMap(hangarFiles);
const portraits = toMap(portraitFiles);
const gear = toMap(gearFiles);

function firstOf(m: Map<string, string>, ...names: string[]): string | null {
  for (const n of names) {
    const url = m.get(n.toLowerCase());
    if (url) return url;
  }
  return null;
}

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Returns a Hangar 2D mecha illustration URL for the given lineage, generation, and faction. */
export function hangarArt(lineage: string, gen: number, faction: number): string | null {
  return firstOf(hangars, `${lineage}-g${gen}-f${faction}`, `${lineage}-g${gen}`, `${lineage}-f${faction}`, lineage, 'general');
}

/** Returns a pilot portrait URL by first name, or a deterministic pooled portrait for the role/faction. */
export function portraitArt(name: string, rival: boolean, faction: number): string | null {
  const first = name.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  const role = rival ? 'rival' : 'pilot';
  const pool = [...portraits.keys()].filter(k => k.startsWith(`${role}-`) && !k.startsWith(`${role}-f`)).sort();
  const pooled = pool.length ? pool[hashStr(name) % pool.length] : '';
  return firstOf(portraits, first, pooled, `${role}-f${faction}`, role);
}

/** Returns a weapon, backpack, or part icon URL for a part/shop item id. */
export function gearArt(id: string): string | null {
  if (!id) return null;
  const k = id.toLowerCase();
  let norm = k;
  if (k.startsWith('bp_')) norm = `bp-${k.slice(3)}`;
  else if (k.startsWith('w_')) norm = k.split('_')[1];
  else if (k.startsWith('proto_')) norm = 'part-proto';
  else if (/^(head|gen|legs)\d+$/.test(k)) norm = `part-${k.replace(/\d+$/, '')}`;
  else if (k === 'spare') norm = 'part-spare';
  return firstOf(gear, norm, `bp-${norm}`, k);
}
