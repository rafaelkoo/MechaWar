// Pictures from src/assets/hangar/ (one render per frame) and src/assets/gear/ (backpacks), picked up by file name.
// Missing pictures fall back to the drawn figures, so nothing breaks without them.
const hangarFiles = import.meta.glob('../assets/hangar/*.{png,webp,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const gearFiles = import.meta.glob('../assets/gear/*.{png,webp,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const toMap = (files: Record<string, string>) => new Map(Object.entries(files).map(([p, u]) => [p.split('/').pop()!.replace(/\.\w+$/, '').toLowerCase(), u]));
const legendFiles = import.meta.glob('../assets/legends/*.{png,webp,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const hangars = toMap(hangarFiles), gear = toMap(gearFiles), legends = toMap(legendFiles);
/** A legend's own render (`src/assets/legends/legend-<id>.jpg`), if there is one. */
export const legendArt = (id: string) => firstOf(legends, `legend-${id}`, id);
const firstOf = (m: Map<string, string>, ...names: string[]) => { for (const n of names) { const u = m.get(n.toLowerCase()); if (u) return u; } return null; };
/** The Hangar picture of a frame: `<frame>-g<gen>` if there is one, else `<frame>`. */
export const hangarArt = (lineage: string, gen: number) => firstOf(hangars, `${lineage}-g${gen}`, lineage);
/** The picture of a backpack (`thr`, `mis`), weapon (`rifle`, `mlr`, `w_snp_2`), or part (`head`, `gen2`, `legs3`). */
export const gearArt = (id: string) => {
  if (!id) return null;
  const clean = id.replace(/:\d+$/, '').toLowerCase();
  const w = clean.match(/^w_([a-z]+?)(?:_\d+)?$/);
  if (w) return firstOf(gear, `w-${w[1]}`, w[1]);
  const pt = clean.match(/^(head|gen|legs)\d*$/);
  if (pt) return firstOf(gear, `part-${pt[1]}`);
  return firstOf(gear, `bp-${clean.replace(/^bp_/, '')}`, `w-${clean}`, `part-${clean}`);
};
