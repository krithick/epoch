// Terrain: a seeded battlefield with height, ground types, line of sight and pathfinding.
import {
  CELL, GW, GH, MAP_W, MAP_H, G_GRASS, G_FOREST, G_ROUGH, G_WATER, G_FORD, G_ROAD, G_MARSH, Cls,
} from './data';
import { Rng } from './rng';

export interface Pt { x: number; y: number }

const PG = 8;                       // path grid cell, metres
export const PW = MAP_W / PG, PH = MAP_H / PG;

// Deployment areas are kept clear of water and woods
export const DEPLOY = [
  { x0: 110, x1: 370, y0: MAP_H - 104, y1: MAP_H - 18 },   // side 0, south
  { x0: 110, x1: 370, y0: 18, y1: 104 },                   // side 1, north
];

export class Terrain {
  h = new Float32Array(GW * GH);
  g = new Uint8Array(GW * GH);
  kind: string;
  rivers: Pt[][] = [];
  riverW = 0;
  fords: { x: number; y: number; r: number }[] = [];
  roads: Pt[][] = [];
  hills: { x: number; y: number; h: number }[] = [];
  private pathCost = new Map<string, Float32Array>();

  constructor(seed: number, kind: string) {
    const rng = new Rng(seed ^ 0x5bd1e995);
    if (kind === 'random') {
      const r = rng.next();
      kind = r < 0.2 ? 'plain' : r < 0.45 ? 'hills' : r < 0.67 ? 'riverflank' : r < 0.85 ? 'crossing' : 'forest';
    }
    this.kind = kind;
    this.generate(rng, kind);
  }

  // ---------- generation ----------
  private generate(rng: Rng, kind: string) {
    const { h, g } = this;
    // Gentle rolling ground from value noise
    const lat = (sz: number) => {
      const w = Math.ceil(MAP_W / sz) + 2, hh = Math.ceil(MAP_H / sz) + 2;
      const v = new Float32Array(w * hh); for (let i = 0; i < v.length; i++) v[i] = rng.next();
      return (x: number, y: number) => {
        const fx = x / sz, fy = y / sz, ix = Math.floor(fx), iy = Math.floor(fy);
        const tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const a = v[iy * w + ix], b = v[iy * w + ix + 1], c = v[(iy + 1) * w + ix], d = v[(iy + 1) * w + ix + 1];
        return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
      };
    };
    const n1 = lat(48), n2 = lat(20), nf = lat(14);
    const hillCount = kind === 'plain' ? 1 : kind === 'hills' ? 4 : 2;
    for (let k = 0; k < hillCount; k++) {
      const big = kind === 'hills' || k === 0;
      this.hills.push({
        x: rng.range(50, MAP_W - 50), y: rng.range(40, MAP_H - 40),
        h: kind === 'plain' ? rng.range(2.5, 4.5) : big ? rng.range(9, 17) : rng.range(4, 8),
      });
    }
    const hillShape = this.hills.map(() => ({ sx: rng.range(28, 64), sy: rng.range(22, 50), a: rng.range(0, Math.PI) }));
    for (let cy = 0; cy < GH; cy++) for (let cx = 0; cx < GW; cx++) {
      const x = (cx + 0.5) * CELL, y = (cy + 0.5) * CELL;
      let z = n1(x, y) * 2.2 + n2(x, y) * 0.8;
      this.hills.forEach((hl, k) => {
        const s = hillShape[k], dx = x - hl.x, dy = y - hl.y;
        const u = dx * Math.cos(s.a) + dy * Math.sin(s.a), v = -dx * Math.sin(s.a) + dy * Math.cos(s.a);
        z += hl.h * Math.exp(-(u * u) / (2 * s.sx * s.sx) - (v * v) / (2 * s.sy * s.sy));
      });
      h[cy * GW + cx] = z;
    }

    // Rivers
    if (kind === 'riverflank' || kind === 'crossing') {
      const pts: Pt[] = [];
      const amp = rng.range(10, 26), lam = rng.range(40, 70), ph = rng.range(0, 6.28);
      this.riverW = rng.range(9, 13);
      if (kind === 'riverflank') {
        const x0 = rng.chance(0.5) ? rng.range(52, 84) : rng.range(MAP_W - 84, MAP_W - 52);
        for (let y = -10; y <= MAP_H + 10; y += 4) pts.push({ x: x0 + amp * 0.6 * Math.sin(y / lam + ph), y });
      } else {
        const y0 = rng.range(150, 172);
        for (let x = -10; x <= MAP_W + 10; x += 4) pts.push({ x, y: y0 + amp * 0.7 * Math.sin(x / lam + ph) });
      }
      this.rivers.push(pts);
      if (kind === 'crossing') {
        const xs = [rng.range(80, 140), rng.range(215, 265), rng.range(340, 400)];
        xs.forEach(x => this.fords.push({ x, y: this.riverYAt(pts, x), r: rng.range(12, 15) }));
      } else {
        const y = rng.range(120, 200);
        this.fords.push({ x: this.riverXAt(pts, y), y, r: 12 });
      }
    }

    // Road
    {
      const x0 = rng.range(170, 310), bend = rng.range(-40, 40), pts: Pt[] = [];
      for (let y = -10; y <= MAP_H + 10; y += 8) pts.push({ x: x0 + bend * Math.sin((y / MAP_H) * Math.PI), y });
      this.roads.push(pts);
      if (kind === 'crossing') {
        // the road crosses at a ford
        const rp = this.rivers[0];
        let best = 1e9, bx = 0, by = 0;
        for (const p of pts) for (const q of rp) { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < best) { best = d; bx = q.x; by = q.y; } }
        if (!this.fords.some(f => Math.abs(f.x - bx) < 40)) this.fords.push({ x: bx, y: by, r: 11 });
      }
    }

    const inDeploy = (x: number, y: number, pad: number) => DEPLOY.some(d => x > d.x0 - pad && x < d.x1 + pad && y > d.y0 - pad && y < d.y1 + pad);

    // Woods and broken ground
    const patches: { x: number; y: number; r: number; t: number }[] = [];
    const nForest = kind === 'forest' ? 6 : kind === 'plain' ? 1 : 2;
    const nRough = kind === 'plain' ? 1 : kind === 'hills' ? 3 : 2;
    const place = (t: number, rmin: number, rmax: number, between: boolean) => {
      for (let tries = 0; tries < 40; tries++) {
        const x = rng.range(20, MAP_W - 20);
        const y = between ? rng.range(115, MAP_H - 115) : rng.range(20, MAP_H - 20);
        const r = rng.range(rmin, rmax);
        if (inDeploy(x, y, r * 0.6)) continue;
        patches.push({ x, y, r, t }); return;
      }
    };
    for (let i = 0; i < nForest; i++) place(G_FOREST, 18, kind === 'forest' ? 46 : 38, false);
    for (let i = 0; i < nRough; i++) place(G_ROUGH, 16, 34, rng.chance(0.7));

    for (let cy = 0; cy < GH; cy++) for (let cx = 0; cx < GW; cx++) {
      const x = (cx + 0.5) * CELL, y = (cy + 0.5) * CELL, i = cy * GW + cx;
      let t = G_GRASS;
      for (const p of patches) {
        const d = Math.hypot(x - p.x, y - p.y) / p.r + (nf(x, y) - 0.5) * 0.7;
        if (d < 1) t = p.t;
      }
      // road
      for (const rd of this.roads) if (this.distPoly(rd, x, y) < 2.6 && t !== G_FOREST) t = G_ROAD;
      // river
      for (const rv of this.rivers) {
        const d = this.distPoly(rv, x, y);
        h[i] -= 2.6 * Math.exp(-(d * d) / (2 * 22 * 22));
        if (d < this.riverW / 2) {
          t = G_WATER;
          for (const f of this.fords) if (Math.hypot(x - f.x, y - f.y) < f.r) t = G_FORD;
        } else if (d < this.riverW / 2 + 9 && nf(x * 1.7, y * 1.7) > 0.68 && t === G_GRASS && !inDeploy(x, y, 0)) t = G_MARSH;
      }
      g[i] = t;
      if (h[i] < 0) h[i] = 0;
    }
  }

  private riverYAt(pts: Pt[], x: number) { let b = pts[0]; for (const p of pts) if (Math.abs(p.x - x) < Math.abs(b.x - x)) b = p; return b.y; }
  private riverXAt(pts: Pt[], y: number) { let b = pts[0]; for (const p of pts) if (Math.abs(p.y - y) < Math.abs(b.y - y)) b = p; return b.x; }
  distPoly(pts: Pt[], x: number, y: number): number {
    let best = 1e9;
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1], dx = b.x - a.x, dy = b.y - a.y;
      const L = dx * dx + dy * dy; let t = L > 0 ? ((x - a.x) * dx + (y - a.y) * dy) / L : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t)); if (d < best) best = d;
    }
    return best;
  }

  // ---------- queries ----------
  idx(x: number, y: number): number {
    let cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    if (cx < 0) cx = 0; else if (cx >= GW) cx = GW - 1;
    if (cy < 0) cy = 0; else if (cy >= GH) cy = GH - 1;
    return cy * GW + cx;
  }
  ground(x: number, y: number): number { return this.g[this.idx(x, y)]; }
  height(x: number, y: number): number {
    const fx = x / CELL - 0.5, fy = y / CELL - 0.5;
    let ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = fx - ix, ty = fy - iy;
    const H = (cx: number, cy: number) => this.h[(cy < 0 ? 0 : cy >= GH ? GH - 1 : cy) * GW + (cx < 0 ? 0 : cx >= GW ? GW - 1 : cx)];
    const a = H(ix, iy), b = H(ix + 1, iy), c = H(ix, iy + 1), d = H(ix + 1, iy + 1);
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  }
  passable(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return true;  // off-map is open (fleeing)
    return this.g[this.idx(x, y)] !== G_WATER;
  }
  speedMul(x: number, y: number, mounted: boolean): number {
    switch (this.ground(x, y)) {
      case G_FOREST: return mounted ? 0.45 : 0.62;
      case G_ROUGH: return mounted ? 0.62 : 0.78;
      case G_WATER: return 0.2;
      case G_FORD: return 0.45;
      case G_ROAD: return 1.08;
      case G_MARSH: return mounted ? 0.4 : 0.5;
    }
    return 1;
  }
  // How badly this ground breaks up a formation of this class (1 = not at all)
  disorder(x: number, y: number, cls: Cls): number {
    const gt = this.ground(x, y);
    if (cls === 'line') cls = 'heavy'; else if (cls === 'light') cls = 'skirm';
    else if (cls === 'art') return gt === G_FOREST ? 0.4 : gt === G_ROUGH ? 0.7 : gt === G_MARSH ? 0.5 : gt === G_FORD || gt === G_WATER ? 0.5 : 1;
    if (gt === G_FOREST) return cls === 'skirm' ? 0.95 : cls === 'archer' ? 0.9 : cls === 'pike' ? 0.3 : cls === 'heavy' ? 0.62 : cls === 'spear' ? 0.55 : 0.45;
    if (gt === G_ROUGH) return cls === 'skirm' ? 1 : cls === 'archer' ? 0.95 : cls === 'pike' ? 0.42 : cls === 'heavy' ? 0.86 : cls === 'spear' ? 0.72 : 0.7;
    if (gt === G_FORD || gt === G_WATER) return cls === 'skirm' ? 0.8 : 0.5;
    if (gt === G_MARSH) return cls === 'pike' ? 0.4 : cls === 'skirm' ? 0.85 : 0.6;
    return 1;
  }

  // Line of sight between two eye points (heights above ground). Woods block sight
  // except within a few metres of their edge, so troops inside woods stay hidden.
  los(x0: number, y0: number, e0: number, x1: number, y1: number, e1: number): boolean {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
    if (L < 4) return true;
    const z0 = this.height(x0, y0) + e0, z1 = this.height(x1, y1) + e1;
    const steps = Math.ceil(L / 2.5);
    for (let s = 1; s < steps; s++) {
      const f = s / steps, x = x0 + dx * f, y = y0 + dy * f, d = L * f;
      let ob = this.height(x, y);
      if (this.ground(x, y) === G_FOREST && d > 7 && L - d > 7) ob += 9;
      if (z0 + (z1 - z0) * f < ob) return false;
    }
    return true;
  }

  // ---------- pathfinding ----------
  private costGrid(cls: Cls): Float32Array {
    let c = this.pathCost.get(cls);
    if (c) return c;
    c = new Float32Array(PW * PH);
    const per = PG / CELL;
    for (let py = 0; py < PH; py++) for (let px = 0; px < PW; px++) {
      let water = 0, ford = 0, sum = 0, n = 0, hmin = 1e9, hmax = -1e9;
      for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) {
        const k = (py * per + j) * GW + (px * per + i), gt = this.g[k];
        const hh = this.h[k]; if (hh < hmin) hmin = hh; if (hh > hmax) hmax = hh;
        n++;
        if (gt === G_WATER) { water++; continue; }
        if (gt === G_FORD) { ford++; sum += 3; continue; }
        sum += groundCost(gt, cls);
      }
      const slope = (hmax - hmin) / PG;
      if (water / n > 0.3 && ford / n < 0.25) c[py * PW + px] = -1;
      else c[py * PW + px] = (sum / Math.max(1, n - water)) + slope * (cls === 'pike' ? 6 : 3);
    }
    this.pathCost.set(cls, c);
    return c;
  }

  findPath(x0: number, y0: number, x1: number, y1: number, cls: Cls): Pt[] {
    const c = this.costGrid(cls);
    const clampI = (v: number, m: number) => v < 0 ? 0 : v >= m ? m - 1 : v;
    let sx = clampI(Math.floor(x0 / PG), PW), sy = clampI(Math.floor(y0 / PG), PH);
    let gx = clampI(Math.floor(x1 / PG), PW), gy = clampI(Math.floor(y1 / PG), PH);
    const N = PW * PH;
    const near = (px: number, py: number) => {           // nearest passable node
      if (c[py * PW + px] >= 0) return [px, py];
      for (let r = 1; r < 8; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        const qx = px + i, qy = py + j;
        if (qx >= 0 && qy >= 0 && qx < PW && qy < PH && c[qy * PW + qx] >= 0) return [qx, qy];
      }
      return [px, py];
    };
    [sx, sy] = near(sx, sy); [gx, gy] = near(gx, gy);
    const start = sy * PW + sx, goal = gy * PW + gx;
    if (start === goal) return [{ x: x1, y: y1 }];
    const gs = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const open: number[] = [start], fs = new Float32Array(N).fill(1e9);
    gs[start] = 0;
    const hfn = (k: number) => { const dx = Math.abs(k % PW - gx), dy = Math.abs(Math.floor(k / PW) - gy); return (dx + dy + (1.414 - 2) * Math.min(dx, dy)) * 0.9; };
    fs[start] = hfn(start);
    let found = false, iter = 0;
    while (open.length && iter++ < 6000) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (fs[open[i]] < fs[open[bi]]) bi = i;
      const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (cur === goal) { found = true; break; }
      if (closed[cur]) continue; closed[cur] = 1;
      const cx = cur % PW, cy = Math.floor(cur / PW);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= PW || ny >= PH) continue;
        const nk = ny * PW + nx; if (closed[nk] || c[nk] < 0) continue;
        if (dx && dy && (c[cy * PW + nx] < 0 || c[ny * PW + cx] < 0)) continue;
        const ng = gs[cur] + (dx && dy ? 1.414 : 1) * (c[cur] + c[nk]) * 0.5;
        if (ng < gs[nk]) { gs[nk] = ng; from[nk] = cur; fs[nk] = ng + hfn(nk); open.push(nk); }
      }
    }
    if (!found) return [{ x: x1, y: y1 }];
    const nodes: Pt[] = [];
    for (let k = goal; k !== -1 && k !== start; k = from[k]) nodes.push({ x: (k % PW + 0.5) * PG, y: (Math.floor(k / PW) + 0.5) * PG });
    nodes.reverse();
    nodes[nodes.length - 1] = { x: x1, y: y1 };
    // String-pull: skip waypoints when the straight line is clear of water and no costlier
    const out: Pt[] = [];
    let ax = x0, ay = y0, i = 0;
    while (i < nodes.length) {
      let j = nodes.length - 1;
      for (; j > i; j--) if (this.clearLine(ax, ay, nodes[j].x, nodes[j].y, cls, c)) break;
      out.push(nodes[j]); ax = nodes[j].x; ay = nodes[j].y; i = j + 1;
    }
    return out;
  }

  private clearLine(x0: number, y0: number, x1: number, y1: number, cls: Cls, c: Float32Array): boolean {
    const L = Math.hypot(x1 - x0, y1 - y0), steps = Math.ceil(L / 3);
    const base = groundCost(G_GRASS, cls);
    for (let s = 1; s < steps; s++) {
      const x = x0 + (x1 - x0) * s / steps, y = y0 + (y1 - y0) * s / steps;
      const gt = this.ground(x, y);
      if (gt === G_WATER) return false;
      const pk = Math.floor(y / PG) * PW + Math.floor(x / PG);
      if (pk >= 0 && pk < c.length && (c[pk] < 0 || c[pk] > base * 1.6)) return false;
    }
    return true;
  }
}

function groundCost(gt: number, cls: Cls): number {
  if (cls === 'line') cls = 'heavy'; else if (cls === 'light') cls = 'skirm';
  if (cls === 'art') return gt === G_FOREST ? 8 : gt === G_ROUGH ? 3 : gt === G_MARSH ? 6 : gt === G_ROAD ? 0.7 : 1;
  switch (gt) {
    case G_FOREST: return cls === 'pike' ? 7 : cls === 'skirm' ? 1.3 : cls === 'archer' ? 1.5 : cls === 'heavy' ? 2.6 : cls === 'spear' ? 3 : 3.6;
    case G_ROUGH: return cls === 'pike' ? 4.5 : cls === 'skirm' ? 1 : cls === 'archer' ? 1.1 : cls === 'heavy' ? 1.3 : cls === 'spear' ? 1.6 : 1.7;
    case G_MARSH: return cls === 'pike' ? 5 : 3;
    case G_ROAD: return 0.9;
  }
  return 1;
}
