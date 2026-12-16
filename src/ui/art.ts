// Pictures from src/assets/hangar/ (one render per frame) and src/assets/gear/ (backpacks), picked up by file name.
// Missing pictures fall back to the drawn figures, so nothing breaks without them.
const hangarFiles = import.meta.glob('../assets/hangar/*.{png,webp,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const gearFiles = import.meta.glob('../assets/gear/*.{png,webp,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const toMap = (files: Record<string, string>) => new Map(Object.entries(files).map(([p, u]) => [p.split('/').pop()!.replace(/\.\w+$/, '').toLowerCase(), u]));
const hangars = toMap(hangarFiles), gear = toMap(gearFiles);
const firstOf = (m: Map<string, string>, ...names: string[]) => { for (const n of names) { const u = m.get(n.toLowerCase()); if (u) return u; } return null; };
/** The Hangar picture of a frame: `<frame>-g<gen>` if there is one, else `<frame>`. */
export const hangarArt = (lineage: string, gen: number) => firstOf(hangars, `${lineage}-g${gen}`, lineage);
/** The picture of a backpack (`thr`, `mis`, …) or a shop item id (`bp_thr`). */
export const gearArt = (id: string) => { if (!id) return null; const w = /^w_([a-z]+)_\d$/.exec(id) ?? /^([a-z]+):\d$/.exec(id); return w ? firstOf(gear, `w-${w[1]}`, w[1]) : firstOf(gear, `bp-${id.replace(/^bp_/, '')}`); };
