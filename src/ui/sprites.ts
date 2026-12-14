// Art hook. Any image dropped into src/assets/sprites/ is picked up here by its file name.
// Nothing is required: when a sprite is missing, the battle view draws the placeholder shape instead.
// See src/assets/sprites/README.md for the list of names and sizes.
const files = import.meta.glob('../assets/sprites/*.{png,webp,svg,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const imgs = new Map<string, HTMLImageElement>();
for (const [path, url] of Object.entries(files)) {
  const name = path.split('/').pop()!.replace(/\.\w+$/, '').toLowerCase(), im = new Image();
  im.src = url; imgs.set(name, im);
}
/** First loaded sprite among the names given (most specific first), or null to fall back to shapes. */
export function sprite(...names: string[]): HTMLImageElement | null {
  for (const n of names) { const im = imgs.get(n.toLowerCase()); if (im && im.complete && im.naturalWidth) return im; }
  return null;
}
export const spriteCount = () => imgs.size;
/** Length in metres along the facing direction. Height follows the image's own proportions. */
export const SPRITE_LEN = { suit: 9, hero: 14, ship: 84, turret: 10, pile: 12, groundTile: 120 };
const patterns = new WeakMap<HTMLImageElement, CanvasPattern>();
export function tile(cx: CanvasRenderingContext2D, im: HTMLImageElement, metres: number): CanvasPattern | null {
  let p = patterns.get(im) ?? null;
  if (!p) { p = cx.createPattern(im, 'repeat'); if (p) { p.setTransform(new DOMMatrix().scale(metres / im.naturalWidth)); patterns.set(im, p); } }
  return p;
}
/** Draws a sprite centred on (x, y), turned to face along (fx, fy). Sprites are drawn facing right. */
export function drawSprite(cx: CanvasRenderingContext2D, im: HTMLImageElement, x: number, y: number, fx: number, fy: number, len: number) {
  const h = (len * im.naturalHeight) / im.naturalWidth;
  cx.save(); cx.translate(x, y); cx.rotate(Math.atan2(fy, fx)); cx.drawImage(im, -len / 2, -h / 2, len, h); cx.restore();
}
