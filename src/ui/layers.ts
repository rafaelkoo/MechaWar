// A Hangar suit put together from pictures in src/assets/layers/: hangar, backpack, body, weapons, and the fists again on top so the
// hands close round the grips. A frame without a `body-<frame>` picture keeps its single render; gear without a picture is left out.
const files = import.meta.glob('../assets/layers/*.{png,webp,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const pics = new Map(Object.entries(files).map(([p, u]) => [p.split('/').pop()!.replace(/\.\w+$/, ''), u]));

/** Points are shares of the picture's own width and height; `ar` is width over height. */
interface Body { ar: number; /** Fists: where a grip sits, and the box (left, top, right, bottom) that covers it. */ r: [number, number]; l: [number, number]; rf: number[]; lf: number[]; /** Where a backpack's middle sits. */ back: [number, number] }
const BODY: Record<string, Body> = {
  general: { ar: 646 / 1024, r: [0.075, 0.425], l: [0.915, 0.54], rf: [0, 0.375, 0.138, 0.475], lf: [0.845, 0.49, 0.99, 0.59], back: [0.515, 0.235] },
};
/** Hand weapons, drawn pointing left: where the hand holds it, its length as a share of the frame, and how far the muzzle or blade hangs down (degrees). */
const HELD: Record<string, { ar: number; at: [number, number]; len: number; down: number }> = {
  rifle: { ar: 1024 / 329, at: [0.775, 0.72], len: 0.54, down: 66 },
  saber: { ar: 1024 / 87, at: [0.84, 0.5], len: 0.6, down: 66 },
};
/** Backpacks seen from the front: width as a share of the frame, and the point that sits on the suit's back. */
const PACK: Record<string, { ar: number; at: [number, number]; len: number }> = {
  thr: { ar: 1024 / 588, at: [0.5, 0.45], len: 0.8 },
};
const TALL = 0.87, FOOT = 0.96; // the body's height in the frame, and where its feet stand

/** The whole picture as HTML, or null when this frame or its main weapon has no picture yet (an empty hand would be wrong). */
export function layered(frame: string, w1: string, w2: string, bp: string, alt: string): string | null {
  const b = BODY[frame], body = pics.get(`body-${frame}`), bay = pics.get('bay'); if (!b || !body || !bay || !HELD[w1] || !pics.has(`w-${w1}`)) return null;
  const w = TALL * b.ar, x0 = 0.5 - w / 2, y0 = FOOT - TALL, pt = (p: [number, number]) => [x0 + p[0] * w, y0 + p[1] * TALL], pc = (n: number) => `${(n * 100).toFixed(2)}%`;
  const held = (id: string, right: boolean) => {
    const h = HELD[id], u = pics.get(`w-${id}`); if (!h || !u) return '';
    const [x, y] = pt(right ? b.r : b.l), H = h.len / h.ar, ax = h.at[0]; // mirrored about the grip for the left hand
    return `<img src="${u}" alt="" style="left:${pc(x - ax * h.len)};top:${pc(y - h.at[1] * H)};width:${pc(h.len)};transform-origin:${pc(ax)} ${pc(h.at[1])};transform:rotate(${right ? -h.down : h.down}deg)${right ? '' : ' scaleX(-1)'}">`;
  };
  const place = `left:${pc(x0)};top:${pc(y0)};width:${pc(w)}`, 
    fist = (f: number[]) => `<img src="${body}" alt="" style="${place};clip-path:inset(${pc(f[1])} ${pc(1 - f[2])} ${pc(1 - f[3])} ${pc(f[0])})">`;
  const k = PACK[bp], pk = pics.get(`bp-${bp}`), [bx, by] = pt(b.back), g1 = held(w1, true), g2 = held(w2, false);
  return `<div class="lay" role="img" aria-label="${alt}"><img class="bay" src="${bay}" alt=""><i class="shade" style="left:28%"></i><i class="shade" style="left:52%"></i>${k && pk ? `<img class="far" src="${pk}" alt="" style="left:${pc(bx - k.at[0] * k.len)};top:${pc(by - k.at[1] * (k.len / k.ar))};width:${pc(k.len)}">` : ''}<img src="${body}" alt="" style="${place}">${g1}${fist(b.rf)}${g2}${g2 ? fist(b.lf) : ''}</div>`;
}
