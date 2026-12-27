// Art hook. Any image dropped into src/assets/sprites/ is picked up here by its file name.
// Nothing is required: when a sprite is missing, the battle view draws the placeholder shape instead.
// See src/assets/sprites/README.md for the list of names and sizes.
const files = import.meta.glob('../assets/sprites/*.{png,webp,svg,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const imgs = new Map<string, HTMLImageElement>();
for (const [path, url] of Object.entries(files)) {
  const name = path.split('/').pop()!.replace(/\.\w+$/, '').toLowerCase(), im = new Image();
  im.src = url; imgs.set(name, im);
}
/** The address of a sprite, for pages outside the battle, or null. */
export const spriteUrl = (...names: string[]) => { for (const n of names) { const im = imgs.get(n.toLowerCase()); if (im) return im.src; } return null; };
/** First loaded sprite among the names given (most specific first), or null to fall back to shapes. */
export function sprite(...names: string[]): HTMLImageElement | null {
  for (const n of names) { const im = imgs.get(n.toLowerCase()); if (im && im.complete && im.naturalWidth) return im; }
  return null;
}
export const spriteCount = () => imgs.size;
/** Length in metres along the facing direction. Height follows the image's own proportions. */
export const SPRITE_LEN = { suit: 7.4, hero: 14, ship: 84, turret: 10, pile: 12, groundTile: 120 };
const patterns = new WeakMap<HTMLImageElement, CanvasPattern>();
export function tile(cx: CanvasRenderingContext2D, im: HTMLImageElement, metres: number): CanvasPattern | null {
  let p = patterns.get(im) ?? null;
  if (!p) { p = cx.createPattern(im, 'repeat'); if (p) { p.setTransform(new DOMMatrix().scale(metres / im.naturalWidth)); patterns.set(im, p); } }
  return p;
}
/** Draws a sprite centred on (x, y), turned to face along (fx, fy). Sprites are drawn facing right. */
export function drawSprite(cx: CanvasRenderingContext2D, im: HTMLImageElement | HTMLCanvasElement, x: number, y: number, fx: number, fy: number, len: number) {
  const h = im instanceof HTMLImageElement ? (len * im.naturalHeight) / im.naturalWidth : (len * im.height) / im.width;
  cx.save(); cx.translate(x, y); cx.rotate(Math.atan2(fy, fx)); cx.drawImage(im, -len / 2, -h / 2, len, h); cx.restore();
}

const tints = new Map<string, HTMLCanvasElement>();
/** The sprite with its pale armour in another colour, kept at the size it is shown at (`px`, device pixels) so small suits stay crisp. Dark parts and the outline stay dark. */
export function tinted(im: HTMLImageElement, col: string, px: number): HTMLCanvasElement {
  const w = px <= 40 ? 48 : px <= 90 ? 96 : Math.min(256, im.naturalWidth), key = `${im.src}|${col}|${w}`, old = tints.get(key); if (old) return old;
  const c = document.createElement('canvas'); c.width = w; c.height = Math.max(1, Math.round((w * im.naturalHeight) / im.naturalWidth));
  const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); // white armour takes the colour
  g.globalCompositeOperation = 'color-dodge'; g.fillStyle = w <= 48 ? '#6b6b6b' : '#4a4a4a'; g.fillRect(0, 0, c.width, c.height); // and stays bright, more so when small
  g.globalCompositeOperation = 'destination-in'; g.drawImage(im, 0, 0, c.width, c.height);
  tints.set(key, c); return c;
}
