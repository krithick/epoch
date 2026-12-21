// The ford below the ruined chapel. Shared by the simulation (walking, sight) and the 3D scene (ground, props).
export interface Circle { x: number; z: number; r: number; h: number; kind: string; s?: number }
export interface Box { x: number; z: number; hx: number; hz: number; rot: number; h: number; kind: string }

export const EDGE = 31;
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const RIVER_W = 3.5;
export const riverZ = (x: number) => 2.1 * Math.sin(x * 0.11 + 0.6) - 1;
export const BRIDGE = { x: 17.6, hw: 1.45, y: 0.42 };
const FORDS = [{ x: 0, r: 5.2 }, { x: -23.5, r: 2.6 }];
export const fordness = (x: number) => { let f = 0; for (const q of FORDS) f = Math.max(f, 1 - smooth(q.r - 0.8, q.r + 1.6, Math.abs(x - q.x))); return f; };
export const onBridge = (x: number, z: number) => Math.abs(x - BRIDGE.x) < BRIDGE.hw && Math.abs(z - riverZ(BRIDGE.x)) < RIVER_W + 1.9;

/** How deep the water is: 0 on dry land, 1 in mid stream. */
export function depth(x: number, z: number) {
  const d = Math.abs(z - riverZ(x)); if (d > RIVER_W) return 0;
  return (1 - (d / RIVER_W) ** 2) * (1 - 0.68 * fordness(x));
}
export function ground(x: number, z: number) {
  const d = Math.abs(z - riverZ(x)), cut = 1 - smooth(RIVER_W * 0.35, RIVER_W + 2.6, d);
  let y = 0.3 * Math.sin(x * 0.13 + 0.4) * Math.cos(z * 0.12) + 0.14 * Math.sin(x * 0.37 + z * 0.21) + 0.05 * Math.sin(x * 1.1 - z * 0.9);
  y += smooth(4, 19, z) * 2.1 + smooth(5, 26, -z) * 1.2;
  y = y * (1 - cut * 0.85) - cut * (1.35 - 0.72 * fordness(x));
  const out = Math.max(Math.abs(x), Math.abs(z)) - EDGE; if (out > 0) y += Math.pow(out, 1.25) * 0.16;
  return y;
}
export const WATER_Y = -0.42;
/** What feet stand on: the ground, or the planks of the bridge. */
export const floor = (x: number, z: number) => onBridge(x, z) ? Math.max(BRIDGE.y, ground(x, z)) : ground(x, z);

export const BOXES: Box[] = [
  { x: -3, z: 16.4, hx: 0.45, hz: 2.4, rot: 0, h: 3.6, kind: 'wall' }, { x: -3, z: 24, hx: 0.45, hz: 3, rot: 0, h: 2.4, kind: 'wall' },
  { x: 7, z: 17, hx: 0.45, hz: 3, rot: 0, h: 2.6, kind: 'wall' }, { x: 7, z: 25, hx: 0.45, hz: 2, rot: 0, h: 4.2, kind: 'wall' },
  { x: 2, z: 27, hx: 5.45, hz: 0.45, rot: 0, h: 5.4, kind: 'apse' },
  { x: -1.9, z: 14, hx: 1.5, hz: 0.45, rot: 0, h: 4.4, kind: 'wall' }, { x: 5.7, z: 14, hx: 1.7, hz: 0.45, rot: 0, h: 3.2, kind: 'wall' },
  { x: -9.5, z: 8.6, hx: 1.5, hz: 0.8, rot: 0.45, h: 1.25, kind: 'cart' },
  { x: -8.5, z: -10, hx: 2.7, hz: 0.35, rot: 0.12, h: 0.95, kind: 'lowwall' }, { x: 9.5, z: -11, hx: 2.4, hz: 0.35, rot: -0.2, h: 0.95, kind: 'lowwall' },
  { x: 12.4, z: 10.5, hx: 2.2, hz: 0.35, rot: 0.9, h: 0.95, kind: 'lowwall' },
];
const T = (x: number, z: number, s = 1): Circle => ({ x, z, r: 0.42 * s, h: 9, kind: 'tree', s });
export const CIRCLES: Circle[] = [
  { x: 0, z: 18, r: 0.42, h: 3.2, kind: 'column' }, { x: 4, z: 18, r: 0.42, h: 1.3, kind: 'column' }, { x: 0, z: 22.4, r: 0.42, h: 2.2, kind: 'column' }, { x: 4, z: 22.4, r: 0.42, h: 3.6, kind: 'column' },
  { x: -6.8, z: 5.4, r: 0.85, h: 1.1, kind: 'rock' }, { x: 6.9, z: -4.9, r: 0.95, h: 1.2, kind: 'rock' }, { x: 13.4, z: 5.9, r: 0.8, h: 1, kind: 'rock' }, { x: -18.4, z: -5.9, r: 0.9, h: 1.1, kind: 'rock' },
  { x: -7.6, z: 9.9, r: 0.38, h: 0.95, kind: 'barrel' }, { x: -7, z: 9.1, r: 0.38, h: 0.95, kind: 'barrel' }, { x: 9, z: 13.2, r: 0.38, h: 0.95, kind: 'barrel' },
  T(-15, -8.5, 1.5), T(-12, 14, 1.1), T(-17, 18, 1.3), T(-21, 11), T(-24, 21, 1.4), T(-14, 25, 1.2), T(-26, 7, 1.1), T(14, 17, 1.2), T(19, 22, 1.4), T(24, 12, 1.1), T(22, 27, 1.2), T(27, 19), T(12, 26),
  T(16, -9, 1.1), T(22, -7, 1.3), T(26, -15, 1.2), T(19, -18, 1.4), T(13, -24, 1.1), T(-22, -13, 1.2), T(-26, -20, 1.3), T(-17, -20, 1.1), T(-10, -25, 1.2), T(27, -25, 1.2), T(-28, -7, 1.1), T(28, 4, 1.1),
];

const N = EDGE * 2 + 2, O = EDGE + 1;           // one metre cells
export class GameMap {
  blocked = new Uint8Array(N * N);
  constructor(public flat = false) {
    if (flat) return;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i - O + 0.5, z = j - O + 0.5;
      if (Math.max(Math.abs(x), Math.abs(z)) > EDGE || this.deep(x, z) || this.solid(x, z, 0.42)) this.blocked[j * N + i] = 1;
    }
  }
  deep(x: number, z: number) { return !this.flat && depth(x, z) > 0.4 && !onBridge(x, z); }
  solid(x: number, z: number, pad: number) {
    for (const c of CIRCLES) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + pad) ** 2) return true;
    for (const b of BOXES) { const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z; if (Math.abs(dx * c + dz * s) < b.hx + pad && Math.abs(-dx * s + dz * c) < b.hz + pad) return true; }
    return false;
  }
  slow(x: number, z: number) { return !this.flat && !onBridge(x, z) && depth(x, z) > 0.08 ? 0.66 : 1; }
  /** Push a body out of anything solid. */
  resolve(p: { x: number; z: number }, r: number) {
    if (this.flat) { const d = Math.hypot(p.x, p.z); if (d > 9) { p.x *= 9 / d; p.z *= 9 / d; } return; }
    for (const c of CIRCLES) { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-5) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; } }
    for (const b of BOXES) {
      const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = p.x - b.x, dz = p.z - b.z; let u = dx * c + dz * s, v = -dx * s + dz * c;
      const pu = b.hx + r - Math.abs(u), pv = b.hz + r - Math.abs(v); if (pu <= 0 || pv <= 0) continue;
      if (pu < pv) u += Math.sign(u || 1) * pu; else v += Math.sign(v || 1) * pv;
      p.x = b.x + u * c - v * s; p.z = b.z + u * s + v * c;
    }
    p.x = Math.max(-EDGE, Math.min(EDGE, p.x)); p.z = Math.max(-EDGE, Math.min(EDGE, p.z));
  }
  cell(x: number, z: number) { return Math.floor(z + O) * N + Math.floor(x + O); }
  open(x: number, z: number) { const i = Math.floor(x + O), j = Math.floor(z + O); return i >= 0 && j >= 0 && i < N && j < N && !this.blocked[j * N + i]; }
  clear(ax: number, az: number, bx: number, bz: number) {
    if (this.flat) return true;
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.4);
    for (let k = 1; k < n; k++) if (!this.open(ax + (bx - ax) * k / n, az + (bz - az) * k / n)) return false;
    return true;
  }
  /** Can someone at A see (or shoot) someone at B? Low walls do not hide a man. */
  sight(ax: number, az: number, bx: number, bz: number) {
    if (this.flat) return true;
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
    for (const c of CIRCLES) { if (c.h < 1.5) continue; const t = Math.max(0, Math.min(1, ((c.x - ax) * dx + (c.z - az) * dz) / L)); if ((ax + dx * t - c.x) ** 2 + (az + dz * t - c.z) ** 2 < c.r * c.r) return false; }
    for (const b of BOXES) {
      if (b.h < 1.5) continue;
      const c = Math.cos(b.rot), s = Math.sin(b.rot), ox = (ax - b.x) * c + (az - b.z) * s, oz = -(ax - b.x) * s + (az - b.z) * c, ux = dx * c + dz * s, uz = -dx * s + dz * c;
      let t0 = 0, t1 = 1;
      for (const [o, u, h] of [[ox, ux, b.hx], [oz, uz, b.hz]] as const) { if (Math.abs(u) < 1e-6) { if (Math.abs(o) > h) { t0 = 2; break; } } else { const a = (-h - o) / u, e = (h - o) / u; t0 = Math.max(t0, Math.min(a, e)); t1 = Math.min(t1, Math.max(a, e)); } }
      if (t0 <= t1) return false;
    }
    return true;
  }
  /** The nearest walkable spot to a point. */
  nearest(x: number, z: number) {
    if (this.flat || this.open(x, z)) return { x, z };
    for (let r = 1; r < 9; r++) for (let k = 0; k < 8 * r; k++) { const a = k / (8 * r) * 6.2832, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r; if (this.open(u, v)) return { x: u, z: v }; }
    return { x: 0, z: -20 };
  }
  private g = new Float32Array(N * N); private from = new Int32Array(N * N); private seen = new Int32Array(N * N); private run = 0;
  /** A* over the grid, then the corners are pulled straight. */
  path(ax: number, az: number, bx: number, bz: number): { x: number; z: number }[] {
    if (this.clear(ax, az, bx, bz)) return [{ x: bx, z: bz }];
    const b = this.nearest(bx, bz), a = this.nearest(ax, az), goal = this.cell(b.x, b.z), start = this.cell(a.x, a.z), gi = goal % N, gj = (goal / N) | 0;
    const { g, from, seen } = this; const run = ++this.run; const heap: [number, number][] = [];
    const push = (f: number, c: number) => { let k = heap.length; heap.push([f, c]); while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    g[start] = 0; seen[start] = run; from[start] = -1; push(0, start);
    let ok = false, guard = 0;
    while (heap.length && guard++ < 5000) {
      const [f, c] = pop(); if (c === goal) { ok = true; break; }
      const i = c % N, j = (c / N) | 0; if (f > g[c] + Math.hypot(i - gi, j - gj) + 0.01) continue;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue; const n = nj * N + ni;
        if (this.blocked[n] || (di && dj && (this.blocked[j * N + ni] || this.blocked[nj * N + i]))) continue;
        const cost = g[c] + (di && dj ? 1.414 : 1) * (this.slow(ni - O + 0.5, nj - O + 0.5) < 1 ? 1.5 : 1);
        if (seen[n] !== run || cost < g[n] - 1e-4) { seen[n] = run; g[n] = cost; from[n] = c; push(cost + Math.hypot(ni - gi, nj - gj), n); }
      }
    }
    if (!ok) return [{ x: b.x, z: b.z }];
    const raw: { x: number; z: number }[] = []; for (let c = goal; c !== -1; c = from[c]) raw.push({ x: c % N - O + 0.5, z: ((c / N) | 0) - O + 0.5 }); raw.reverse(); raw[raw.length - 1] = { x: b.x, z: b.z };
    const out: { x: number; z: number }[] = []; let px = ax, pz = az, k = 0;
    while (k < raw.length) { let m = raw.length - 1; while (m > k && !this.clear(px, pz, raw[m].x, raw[m].z)) m--; out.push(raw[m]); px = raw[m].x; pz = raw[m].z; k = m + 1; }
    return out;
  }
}
export const PLACES: Record<string, { x: number; z: number; name: string }> = {
  ford: { x: 0, z: 3.4, name: 'the ford' }, bridge: { x: BRIDGE.x, z: 5, name: 'the plank bridge' }, chapel: { x: 2, z: 12, name: 'the chapel' },
  cart: { x: -9.5, z: 6.8, name: 'the cart' }, oak: { x: -15, z: -6.6, name: 'the old oak' }, shallows: { x: -23.5, z: 3, name: 'the west shallows' }, start: { x: 0, z: -20, name: 'our own bank' },
};
