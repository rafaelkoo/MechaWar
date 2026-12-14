// 2D Hangar & Portrait art hook. Any image dropped into src/assets/hangar/ or src/assets/portraits/
// is picked up here by file name. Missing images fall back cleanly without breaking the UI.
const hangarFiles = import.meta.glob('../assets/hangar/*.{png,webp,svg,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const portraitFiles = import.meta.glob('../assets/portraits/*.{png,webp,svg,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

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

function firstOf(m: Map<string, string>, ...names: string[]): string | null {
  for (const n of names) {
    const url = m.get(n.toLowerCase());
    if (url) return url;
  }
  return null;
}

/** Returns a Hangar 2D mecha illustration URL for the given lineage, generation, and faction. */
export function hangarArt(lineage: string, gen: number, faction: number): string | null {
  return firstOf(hangars, `${lineage}-g${gen}-f${faction}`, `${lineage}-g${gen}`, `${lineage}-f${faction}`, lineage, 'general');
}

/** Returns a pilot portrait URL by first name, or faction/role fallback if present. */
export function portraitArt(name: string, rival: boolean, faction: number): string | null {
  const first = name.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  const role = rival ? 'rival' : 'pilot';
  return firstOf(portraits, first, `${role}-f${faction}`, role);
}
