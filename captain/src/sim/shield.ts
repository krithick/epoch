// A shield is a thing in the world, not a rule: a plate with a place, a direction and an outline. What flies into it stops there, whether he is
// guarding at that moment or not; what misses it flies on. Blows hack pieces off it, and where a piece is gone nothing is stopped any more.
import { type Fighter, type World } from './core';
import { floor } from './map';

/** Where the plate is: its middle (sideways and ahead in the world's own directions, y above his ground), the way it faces, and which way is up on it. */
export interface Plate { x: number; y: number; z: number; nx: number; ny: number; nz: number; ux: number; uy: number; uz: number }
/** The same for a man who is not on the screen: x to his left, z ahead of him. Measured from the real postures. */
const HOLD: Record<string, number[]> = { free: [0.26, 1.20, 0.37, 0.38, 0.06, 0.92, -0.05, 1.00, -0.05], b0: [0.12, 1.55, 0.41, 0.04, 0.56, 0.83, -0.03, 0.83, -0.56], b1: [-0.16, 1.25, 0.48, -0.55, 0.06, 0.83, 0.02, 1.00, -0.06], b2: [0.35, 1.26, 0.33, 0.64, 0.05, 0.76, -0.07, 1.00, -0.01], b3: [0.12, 1.00, 0.42, 0.10, -0.15, 0.98, 0, 0.99, 0.15], go: [0.40, 1.10, 0.16, 0.78, 0.05, 0.62, -0.06, 1.00, -0.01], run: [0.34, 1.08, 0.16, 0.48, 0.05, 0.88, -0.08, 1.00, -0.02], hit: [0.3, 1.13, 0.25, 0.64, 0.06, 0.77, -0.02, 1.0, -0.02],
  // the simple men in a crowd, from their recorded movements
  cRoof: [0.08, 1.80, 0.24, 0, 0.93, 0.36, 0, 0.36, -0.93], cGuard: [0.22, 1.17, 0.39, 0.3, 0.06, 0.95, -0.05, 1.0, -0.05], cWall: [0.12, 1.21, 0.42, 0.05, 0.17, 0.98, -0.03, 0.99, -0.16], cGo: [0.39, 1.02, 0.15, 0.8, 0.05, 0.59, -0.05, 1.0, -0.01], cPress: [0.22, 1.17, 0.4, 0.3, 0.06, 0.95, -0.05, 1.0, -0.04], cRun: [0.3, 1.13, 0.28, 0.45, 0.05, 0.89, -0.07, 1.0, -0.02], cIdle: [0.38, 1.02, 0.14, 0.8, 0.05, 0.59, -0.04, 1.0, -0.02] };
export function heldAt(k: string, yaw: number, o: Plate): Plate { const h = HOLD[k] || HOLD.free, s = Math.sin(yaw), c = Math.cos(yaw); o.x = h[0] * c + h[2] * s; o.y = h[1]; o.z = -h[0] * s + h[2] * c; o.nx = h[3] * c + h[5] * s; o.ny = h[4]; o.nz = -h[3] * s + h[5] * c; o.ux = h[6] * c + h[8] * s; o.uy = h[7]; o.uz = -h[6] * s + h[8] * c; return o; }
const P: Plate = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1, ux: 0, uy: 1, uz: 0 };
/** The plate of this man now: as it is on the screen if he is on it. */
export function plateOf(f: Fighter, now: number): Plate { if (f.plate && now - f.plateT < 0.12) return f.plate; const v = Math.hypot(f.vx, f.vz); return heldAt(f.blocking ? 'b' + f.guard : f.phase === 'free' ? v > 3 ? 'run' : v > 0.8 && f.target < 0 ? 'go' : 'free' : 'hit', f.yaw, P); }
/** The outline: straight at the top, running to a point, less what has been hacked off. */
export function onPlate(x: number, y: number, chips: number[][]) { if (y > 0.335 || y < -0.43) return false; const t = Math.max(0, (-0.08 - y) / 0.35); if (Math.abs(x) > 0.312 * Math.sqrt(Math.max(0, 1 - t * t * 0.88))) return false; for (const [a, b, d] of chips) if (a * x + b * y > d) return false; return true; }
/** Does the way from a to b go into this plate from its front? Then the spot on it, sideways and up. Heights are above the ground of the man who holds it, places are measured from him. */
export function meets(p: Plate, chips: number[][], ax: number, ay: number, az: number, bx: number, by: number, bz: number): [number, number] | null {
  const cx = p.x + p.nx * 0.06, cy = p.y + p.ny * 0.06, cz = p.z + p.nz * 0.06, d0 = (ax - cx) * p.nx + (ay - cy) * p.ny + (az - cz) * p.nz, d1 = (bx - cx) * p.nx + (by - cy) * p.ny + (bz - cz) * p.nz; if (d0 <= 0 || d1 > 0) return null; const t = d0 / (d0 - d1), x = ax + (bx - ax) * t - cx, y = ay + (by - ay) * t - cy, z = az + (bz - az) * t - cz, lx = x * (p.uy * p.nz - p.uz * p.ny) + y * (p.uz * p.nx - p.ux * p.nz) + z * (p.ux * p.ny - p.uy * p.nx), ly = x * p.ux + y * p.uy + z * p.uz; return onPlate(lx, ly, chips) ? [lx, ly] : null;
}
/** The way something flew in the last instant, against the shield of one man. */
export function caught(f: Fighter, now: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) { if (!f.w.shield || (x1 - f.x) ** 2 + (z1 - f.z) ** 2 > 1.7) return null; const g = floor(f.x, f.z); return meets(plateOf(f, now), f.chips, x0 - f.x, y0 - g, z0 - f.z, x1 - f.x, y1 - g, z1 - f.z); }

const LEVEL = [74, 48, 22];
/** A shield takes a blow. Each time enough of it is gone, a piece comes off on the side that was struck; at last the rest bursts. The captain's own is hacked about, but holds. */
export function batter(w: World, v: Fighter, cost: number, by: number, zone: number): 'holds' | 'broken' {
  const was = v.wood; v.wood -= cost; if (v === w.captain) v.wood = Math.max(24, v.wood); if (v.wood <= 0) { burst(w, v, by, zone); return 'broken'; }
  for (const l of LEVEL) if (was > l && v.wood <= l && v.chips.length < 4) { const c = chip(zone, w.cuts.next(), w.cuts.next(), v.chips); v.chips.push(c); w.ev('chip', v, { by, zone, n: v.chips.length - 1, cut: c }); } return 'holds';
}
/** Which piece: struck from above it loses a corner of the top, from a side that edge, from below the point. */
export function chip(zone: number, r: number, q: number, have: number[][]) { const s = zone === 1 ? 1 : zone === 2 ? -1 : r < 0.5 ? 1 : -1; let a = zone === 0 ? 0.62 * s : zone === 3 ? 0.55 * s : 0.94 * s, b = zone === 0 ? 0.78 : zone === 3 ? -0.83 : (q - 0.35) * 0.9, d = zone === 0 ? 0.25 : zone === 3 ? 0.22 : 0.155; const l = Math.hypot(a, b); a /= l; b /= l; d += (r * q - 0.25) * 0.08; for (const c of have) if (c[0] * a + c[1] * b > 0.75) d = Math.min(d, c[2] - 0.095); return [a, b, Math.max(0.02, d)]; }
export function burst(w: World, v: Fighter, by: number, zone: number, more: object = {}) { v.wood = 0; v.w = { ...v.w, shield: false }; v.blocking = false; w.ev('shatter', v, { by, zone, ...more }); }
