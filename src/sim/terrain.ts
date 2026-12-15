import { BASE_W, H, RNG, W } from '../core/config';

export type Circle = [number, number, number];
export type Rect = [number, number, number, number];
export interface Terrain { hills: Circle[]; forests: Circle[]; water: Circle[]; blds: Rect[]; /** Map width in metres (960 unless set). */ w?: number }

/** Builds a point-symmetric map from a seed so neither side gets better ground. */
export function genTerrain(seed: number, junkyard = false, w = BASE_W): Terrain {
  const r = new RNG(seed ^ 0x51ed), T: Terrain = { hills: [], forests: [], water: [], blds: [], ...(w !== BASE_W ? { w } : {}) }, k = w / BASE_W; // a longer field spreads the ground out and has more of it
  const mir = (c: Circle): Circle => [w - c[0], H - c[1], c[2]];
  const both = (l: Circle[], c: Circle) => { l.push(c, mir(c)); };
  const far = (x: number, y: number, rad: number) => [...T.hills, ...T.forests, ...T.water].every(c => Math.hypot(c[0] - x, c[1] - y) > (c[2] + rad) * 0.8);
  const place = (l: Circle[], n: number, x0: number, x1: number, r0: number, r1: number) => {
    for (let i = 0, tries = 0; i < n && tries < 40; tries++) {
      const rad = r.range(r0, r1), x = r.range(x0, x1), y = r.range(60, H - 60);
      if (far(x, y, rad)) { both(l, [x, y, rad]); i++; }
    }
  };
  place(T.hills, Math.round((1 + r.int(2)) * k), 300 * k, 440 * k, 50, 72);
  place(T.forests, Math.round((2 + r.int(2) + (junkyard ? 1 : 0)) * k), 270 * k, 460 * k, 30, 48);
  place(T.water, Math.round(r.int(2) * k), 290 * k, 420 * k, 30, 42);
  for (let i = 0, n = 1 + r.int(2) + (junkyard ? 2 : 0); i < n; i++) {
    const bw = r.range(18, 30), bh = r.range(36, 70), x = r.range(330 * k, 440 * k), y = r.range(70, H - 70 - bh);
    T.blds.push([x, y, bw, bh], [w - x - bw, H - y - bh, bw, bh]);
  }
  if (r.chance(0.5)) T.forests.push([w / 2, H / 2, r.range(26, 36)]);
  return T;
}

const inC = (l: Circle[], x: number, y: number) => { for (const c of l) if (Math.hypot(x - c[0], y - c[1]) < c[2]) return true; return false; };
export const onHill = (T: Terrain, x: number, y: number) => inC(T.hills, x, y);
export const inForest = (T: Terrain, x: number, y: number) => inC(T.forests, x, y);
export const inWater = (T: Terrain, x: number, y: number) => inC(T.water, x, y);
export function inBld(T: Terrain, x: number, y: number, m: number): boolean {
  for (const b of T.blds) if (x > b[0] - m && x < b[0] + b[2] + m && y > b[1] - m && y < b[1] + b[3] + m) return true;
  return false;
}
/** True when a building stands between two points (blocks sight and direct fire). */
export function losBlocked(T: Terrain, x1: number, y1: number, x2: number, y2: number): boolean {
  const dx = x2 - x1, dy = y2 - y1;
  for (const b of T.blds) {
    let t0 = 0, t1 = 1, ok = true;
    for (const [p, q] of [[-dx, x1 - b[0]], [dx, b[0] + b[2] - x1], [-dy, y1 - b[1]], [dy, b[1] + b[3] - y1]]) {
      if (p === 0) { if (q < 0) { ok = false; break; } } else { const t = q / p; if (p < 0) { if (t > t1) { ok = false; break; } if (t > t0) t0 = t; } else { if (t < t0) { ok = false; break; } if (t < t1) t1 = t; } }
    }
    if (ok && t0 < t1) return true;
  }
  return false;
}

/* ---------- finding a way round buildings ---------- */
function segHits(T: Terrain, x1: number, y1: number, x2: number, y2: number, m: number): boolean {
  const dx = x2 - x1, dy = y2 - y1;
  for (const b of T.blds) {
    const bx = b[0] - m, by = b[1] - m, bw = b[2] + 2 * m, bh = b[3] + 2 * m; let t0 = 0, t1 = 1, ok = true;
    for (const [p, q] of [[-dx, x1 - bx], [dx, bx + bw - x1], [-dy, y1 - by], [dy, by + bh - y1]]) {
      if (p === 0) { if (q <= 0) { ok = false; break; } } else { const t = q / p; if (p < 0) { if (t > t1) { ok = false; break; } if (t > t0) t0 = t; } else { if (t < t0) { ok = false; break; } if (t < t1) t1 = t; } }
    }
    if (ok && t1 - t0 > 1e-6) return true;
  }
  return false;
}
const cornerCache = new WeakMap<Terrain, Map<number, [number, number][]>>();
function corners(T: Terrain, m: number): [number, number][] {
  let byM = cornerCache.get(T); if (!byM) cornerCache.set(T, (byM = new Map()));
  const k = Math.round(m); let c = byM.get(k);
  if (!c) {
    c = []; const e = m + 2;
    for (const b of T.blds) for (const [x, y] of [[b[0] - e, b[1] - e], [b[0] + b[2] + e, b[1] - e], [b[0] - e, b[1] + b[3] + e], [b[0] + b[2] + e, b[1] + b[3] + e]]) if (x > 4 && y > 4 && x < W - 4 && y < H - 4 && !inBld(T, x, y, m)) c.push([x, y]);
    byM.set(k, c);
  }
  return c;
}
/**
 * Where to head next to get from (x, y) to (tx, ty) without walking into a building.
 * Returns the target itself when the way is clear, otherwise the first corner on the shortest way round.
 */
export function waypoint(T: Terrain, x: number, y: number, tx: number, ty: number, m: number): [number, number] {
  if (!T.blds.length) return [tx, ty];
  // Standing inside a building's safety margin: step straight out of it first.
  for (const b of T.blds) if (x > b[0] - m && x < b[0] + b[2] + m && y > b[1] - m && y < b[1] + b[3] + m) {
    const l = x - (b[0] - m), r = b[0] + b[2] + m - x, u = y - (b[1] - m), d = b[1] + b[3] + m - y, mn = Math.min(l, r, u, d);
    return mn === l ? [x - l - 2, y] : mn === r ? [x + r + 2, y] : mn === u ? [x, y - u - 2] : [x, y + d + 2];
  }
  // A target inside a margin is pulled out to the nearest free spot, so there is always a last leg to it.
  for (const b of T.blds) if (tx > b[0] - m && tx < b[0] + b[2] + m && ty > b[1] - m && ty < b[1] + b[3] + m) {
    const l = tx - (b[0] - m), r = b[0] + b[2] + m - tx, u = ty - (b[1] - m), d = b[1] + b[3] + m - ty, mn = Math.min(l, r, u, d);
    if (mn === l) tx -= l + 1; else if (mn === r) tx += r + 1; else if (mn === u) ty -= u + 1; else ty += d + 1;
  }
  if (!segHits(T, x, y, tx, ty, m)) return [tx, ty];
  // Shortest path over the building corners (a small visibility graph).
  const N = corners(T, m), n = N.length, dist = new Array<number>(n + 1).fill(Infinity), first = new Array<number>(n + 1).fill(-1), done = new Array<boolean>(n + 1).fill(false);
  for (let i = 0; i < n; i++) if (!segHits(T, x, y, N[i][0], N[i][1], m)) { dist[i] = Math.hypot(N[i][0] - x, N[i][1] - y); first[i] = i; }
  for (;;) {
    let b = -1; for (let i = 0; i <= n; i++) if (!done[i] && dist[i] < Infinity && (b < 0 || dist[i] < dist[b])) b = i;
    if (b < 0) return [tx, ty];
    if (b === n) return N[first[n]];
    done[b] = true;
    for (let j = 0; j <= n; j++) {
      if (done[j]) continue;
      const jx = j === n ? tx : N[j][0], jy = j === n ? ty : N[j][1], w = dist[b] + Math.hypot(jx - N[b][0], jy - N[b][1]);
      if (w < dist[j] && !segHits(T, N[b][0], N[b][1], jx, jy, m)) { dist[j] = w; first[j] = first[b]; }
    }
  }
}
