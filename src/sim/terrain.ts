import { H, RNG, W } from '../core/config';

export type Circle = [number, number, number];
export type Rect = [number, number, number, number];
export interface Terrain { hills: Circle[]; forests: Circle[]; water: Circle[]; blds: Rect[] }

/** Builds a point-symmetric map from a seed so neither side gets better ground. */
export function genTerrain(seed: number, junkyard = false): Terrain {
  const r = new RNG(seed ^ 0x51ed), T: Terrain = { hills: [], forests: [], water: [], blds: [] };
  const mir = (c: Circle): Circle => [W - c[0], H - c[1], c[2]];
  const both = (l: Circle[], c: Circle) => { l.push(c, mir(c)); };
  const far = (x: number, y: number, rad: number) => [...T.hills, ...T.forests, ...T.water].every(c => Math.hypot(c[0] - x, c[1] - y) > (c[2] + rad) * 0.8);
  const place = (l: Circle[], n: number, x0: number, x1: number, r0: number, r1: number) => {
    for (let i = 0, tries = 0; i < n && tries < 40; tries++) {
      const rad = r.range(r0, r1), x = r.range(x0, x1), y = r.range(60, H - 60);
      if (far(x, y, rad)) { both(l, [x, y, rad]); i++; }
    }
  };
  place(T.hills, 1 + r.int(2), 300, 440, 50, 72);
  place(T.forests, 2 + r.int(2) + (junkyard ? 1 : 0), 270, 460, 30, 48);
  place(T.water, r.int(2), 290, 420, 30, 42);
  for (let i = 0, n = 1 + r.int(2) + (junkyard ? 2 : 0); i < n; i++) {
    const bw = r.range(18, 30), bh = r.range(36, 70), x = r.range(330, 440), y = r.range(70, H - 70 - bh);
    T.blds.push([x, y, bw, bh], [W - x - bw, H - y - bh, bw, bh]);
  }
  if (r.chance(0.5)) T.forests.push([W / 2, H / 2, r.range(26, 36)]);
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
