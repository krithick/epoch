// Terrain: a seeded battlefield with height, ground types, line of sight and pathfinding.
import {
  CELL, GW, GH, MAP_W, MAP_H, G_GRASS, G_FOREST, G_ROUGH, G_WATER, G_FORD, G_ROAD, G_MARSH, Cls,
  G_SAND, G_TOWN, G_WALL, G_TRENCH, G_BRIDGE, G_ROCK, G_FIELD, G_ASH, blocksMove,
} from './data';
import { Rng } from './rng';

export interface Pt { x: number; y: number }
export interface Rect { x0: number; y0: number; x1: number; y1: number }     // in terrain cells, x1/y1 exclusive

const PG = 8;                       // path grid cell, metres
export let PW = MAP_W / PG, PH = MAP_H / PG;

// Deployment areas are kept clear of water and woods. They scale with the table.
export function deployZone(side: number) {
  const sx = MAP_W / 480, sy = MAP_H / 320;
  const x0 = MAP_W / 2 - 130 * sx, x1 = MAP_W / 2 + 130 * sx;
  return side === 0 ? { x0, x1, y0: MAP_H - 104 * sy, y1: MAP_H - 18 * sy } : { x0, x1, y0: 18 * sy, y1: 104 * sy };
}

// Brushes for painting the table, in the editor or as a power during battle
export const BRUSHES: { key: string; name: string; g?: number; tip: string }[] = [
  { key: 'grass', name: 'Grass', g: G_GRASS, tip: 'Open ground. Clears whatever was there.' },
  { key: 'forest', name: 'Forest', g: G_FOREST, tip: 'Hides troops, breaks up formations, stops cavalry. Burns.' },
  { key: 'field', name: 'Farmland', g: G_FIELD, tip: 'Crops and hedges: slightly slower going. Burns in summer.' },
  { key: 'rough', name: 'Broken ground', g: G_ROUGH, tip: 'Rocks, scrub and craters. Pikes and cavalry hate it.' },
  { key: 'marsh', name: 'Marsh', g: G_MARSH, tip: 'Slow and exhausting. Horses and guns bog down.' },
  { key: 'sand', name: 'Sand', g: G_SAND, tip: 'Beach and desert. Tiring to march across.' },
  { key: 'road', name: 'Road', g: G_ROAD, tip: 'The fastest way across the table.' },
  { key: 'water', name: 'Deep water', g: G_WATER, tip: 'River, lake or sea. Nobody crosses unless it freezes.' },
  { key: 'ford', name: 'Ford', g: G_FORD, tip: 'Shallow water that can be waded, slowly and in disorder.' },
  { key: 'bridge', name: 'Bridge', g: G_BRIDGE, tip: 'Paint it across water. It can be blown up later.' },
  { key: 'town', name: 'Town', g: G_TOWN, tip: 'Houses: cover from fire, blocks sight, slow streets. Burns.' },
  { key: 'wall', name: 'Stone wall', g: G_WALL, tip: 'Impassable. Men behind it are hard to hit. Cannon can breach it.' },
  { key: 'trench', name: 'Trench', g: G_TRENCH, tip: 'Men inside are almost impossible to hit, but slow to climb out.' },
  { key: 'rock', name: 'Cliff and rock', g: G_ROCK, tip: 'Impassable crags.' },
  { key: 'raise', name: 'Raise hill', tip: 'Higher ground sees further and fights downhill.' },
  { key: 'mountain', name: 'Mountain', tip: 'A steep peak with bare rock on top.' },
  { key: 'lower', name: 'Lower ground', tip: 'Dig the ground down: valleys and riverbeds.' },
  { key: 'flatten', name: 'Flatten', tip: 'Level the ground to the height under the cursor.' },
];

export class Terrain {
  h: Float32Array;
  g: Uint8Array;
  kind: string;
  rivers: Pt[][] = [];
  riverW = 0;
  fords: { x: number; y: number; r: number }[] = [];
  roads: Pt[][] = [];
  hills: { x: number; y: number; h: number }[] = [];
  private pathCost = new Map<string, Float32Array>();
  cov: Uint8Array;                 // how hard a man standing here is to hit, 100 = in the open
  frozen = false;                  // a hard winter: rivers and lakes can be crossed on the ice
  version = 0;                     // goes up whenever the ground changes

  constructor(seed: number, kind: string, custom?: { h: Float32Array; g: Uint8Array }) {
    PW = MAP_W / PG; PH = MAP_H / PG;
    this.h = new Float32Array(GW * GH); this.g = new Uint8Array(GW * GH); this.cov = new Uint8Array(GW * GH);
    const rng = new Rng(seed ^ 0x5bd1e995);
    if (custom && custom.h.length === GW * GH) {
      this.kind = 'custom'; this.h.set(custom.h); this.g.set(custom.g);
    } else {
      if (kind === 'random') {
        const r = rng.next();
        kind = r < 0.2 ? 'plain' : r < 0.45 ? 'hills' : r < 0.67 ? 'riverflank' : r < 0.85 ? 'crossing' : 'forest';
      }
      this.kind = kind;
      if (kind === 'blank') { for (let i = 0; i < this.h.length; i++) this.h[i] = 0.4; }
      else {
        const base = kind === 'pass' || kind === 'fortress' ? 'hills' : kind === 'farmland' ? 'crossing' : ['plain', 'hills', 'riverflank', 'crossing', 'forest'].includes(kind) ? kind : 'plain';
        this.generate(rng, base, kind);
        if (kind !== base) this.overlay(rng, kind);
      }
    }
    this.computeCover(0, 0, GW, GH);
  }

  // ---------- generation ----------
  private generate(rng: Rng, kind: string, real = kind) {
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

    const DZ = [deployZone(0), deployZone(1)];
    const inDeploy = (x: number, y: number, pad: number) => DZ.some(d => x > d.x0 - pad && x < d.x1 + pad && y > d.y0 - pad && y < d.y1 + pad);

    // Woods and broken ground
    const patches: { x: number; y: number; r: number; t: number }[] = [];
    const own = real !== kind;
    const nForest = own ? (real === 'pass' ? 2 : real === 'desert' || real === 'trenches' ? 0 : 1) : kind === 'forest' ? 6 : kind === 'plain' ? 1 : 2;
    const nRough = own ? (real === 'desert' ? 3 : 1) : kind === 'plain' ? 1 : kind === 'hills' ? 3 : 2;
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

  // ---------- the newer battlefields, drawn over a base map ----------
  private overlay(rng: Rng, kind: string) {
    const { h, g } = this, W = MAP_W, H = MAP_H, sx = W / 480, sy = H / 320;
    const cell = (x: number, y: number) => { const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); return cx < 0 || cy < 0 || cx >= GW || cy >= GH ? -1 : cy * GW + cx; };
    const each = (fn: (x: number, y: number, i: number) => void) => { for (let cy = 0; cy < GH; cy++) for (let cx = 0; cx < GW; cx++) fn((cx + 0.5) * CELL, (cy + 0.5) * CELL, cy * GW + cx); };
    const noise = (x: number, y: number, f: number) => { const a = Math.sin(x * 0.071 * f + 1.3) * Math.cos(y * 0.053 * f - 0.7) + Math.sin((x + y) * 0.031 * f + 2.1) * 0.6; return a * 0.5 + 0.5; };
    const rect = (x0: number, y0: number, x1: number, y1: number, t: number, keep?: (old: number) => boolean) => {
      for (let y = Math.max(0, y0); y < Math.min(H, y1); y += CELL) for (let x = Math.max(0, x0); x < Math.min(W, x1); x += CELL) { const k = cell(x + 0.1, y + 0.1); if (k >= 0 && (!keep || keep(g[k]))) g[k] = t; }
    };
    const line = (pts: Pt[], wd: number, t: number, keep?: (old: number) => boolean) => {
      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k], b = pts[k + 1], L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(L / 1);
        for (let s = 0; s <= n; s++) {
          const x = a.x + (b.x - a.x) * s / n, y = a.y + (b.y - a.y) * s / n;
          for (let dy = -wd / 2; dy <= wd / 2; dy += 1) for (let dx = -wd / 2; dx <= wd / 2; dx += 1) { const c = cell(x + dx, y + dy); if (c >= 0 && (!keep || keep(g[c]))) g[c] = t; }
        }
      }
    };
    const notWater = (o: number) => o !== G_WATER && o !== G_FORD && o !== G_BRIDGE;
    if (kind === 'pass') {
      // two mountain ranges close in on a winding pass that opens out at both ends
      const amp = rng.range(18, 34) * sx, lam = rng.range(60, 95) * sy, ph = rng.range(0, 6.28), half = 0.16 * W;
      each((x, y, i) => {
        const c = W / 2 + amp * Math.sin(y / lam + ph), edge = Math.max(0, 1 - Math.min(y, H - y) / (H * 0.3));
        const hw = half + 0.24 * W * edge * edge, d = Math.abs(x - c) - hw;
        if (d > 0) {
          const n = noise(x, y, 1.6);
          h[i] += Math.min(46, d * 0.42 * (0.7 + 0.6 * n)) + n * 4;
          if (d > 26 + n * 18) g[i] = G_ROCK; else if (d > 8 && g[i] === G_GRASS) g[i] = n > 0.55 ? G_FOREST : G_ROUGH;
          else if (g[i] === G_WATER || g[i] === G_FORD) g[i] = G_ROUGH;
        }
      });
      this.roads = [[...Array(Math.ceil(H / 8) + 3)].map((_, k) => ({ x: W / 2 + amp * Math.sin((k * 8 - 10) / lam + ph), y: k * 8 - 10 }))];
      line(this.roads[0], 4, G_ROAD, o => o !== G_ROCK);
    } else if (kind === 'coast') {
      // the sea on one flank, a sand beach, a little cove and dunes behind it
      const east = rng.chance(0.5), shore = rng.range(0.2, 0.27) * W, cove = rng.range(0.3, 0.7) * H, cw = rng.range(30, 50) * sy;
      each((x, y, i) => {
        const fromEdge = east ? W - x : x;
        const sh = shore + 9 * Math.sin(y / (37 * sy)) + 5 * Math.sin(y / (13 * sy) + 1) + 22 * sx * Math.exp(-((y - cove) ** 2) / (2 * cw * cw));
        if (fromEdge < sh) { g[i] = G_WATER; h[i] = Math.max(0, h[i] * 0.2 - (sh - fromEdge) * 0.02); }
        else if (fromEdge < sh + 11 + 4 * noise(x, y, 2)) { g[i] = G_SAND; h[i] *= 0.4; }
        else if (fromEdge < sh + 30 && noise(x, y, 3) > 0.62 && g[i] === G_GRASS) { g[i] = G_SAND; h[i] += 0.8; }
      });
      this.rivers = [];
    } else if (kind === 'town' || kind === 'farmland') {
      // fields and hedgerows, a town or a hamlet where the roads meet
      const fw = rng.range(36, 52), fh = rng.range(28, 40);
      for (let y0 = 0; y0 < H; y0 += fh) for (let x0 = 0; x0 < W; x0 += fw) {
        const r = rng.next();
        if (r < 0.55) rect(x0 + 2, y0 + 2, x0 + fw - 2, y0 + fh - 2, G_FIELD, o => o === G_GRASS);
        if (kind === 'farmland' && rng.chance(0.55)) { line([{ x: x0, y: y0 }, { x: x0 + fw, y: y0 }], 2, G_FOREST, o => o === G_GRASS || o === G_FIELD); }
        if (kind === 'farmland' && rng.chance(0.4)) { line([{ x: x0, y: y0 }, { x: x0, y: y0 + fh }], 2, G_FOREST, o => o === G_GRASS || o === G_FIELD); }
      }
      const tx = W / 2 + rng.range(-40, 40) * sx, ty = H / 2 + rng.range(-12, 12) * sy, R = kind === 'town' ? 62 * Math.min(sx, sy) + 14 : 22;
      const ew: Pt[] = [{ x: -10, y: ty + rng.range(-8, 8) }, { x: tx, y: ty }, { x: W + 10, y: ty + rng.range(-8, 8) }];
      this.roads.push(ew);
      for (let by = ty - R; by < ty + R; by += 15) for (let bx = tx - R; bx < tx + R; bx += 17) {
        const d = Math.hypot(bx + 6 - tx, by + 5 - ty) / R;
        if (d > 1 || rng.chance(d * 0.5)) continue;
        if (Math.abs(by + 5 - ty) < 9 && kind === 'town') { rect(bx - 2, by + 1, bx + 15, by + 9, G_ROAD); continue; }      // the market square and high street
        rect(bx + 1, by + 1, bx + 13, by + 11, G_TOWN, notWater);
      }
      for (const rd of this.roads) line(rd, 4, G_ROAD, o => o !== G_TOWN || kind === 'farmland');
      for (const rd of this.roads) line(rd, 4, G_BRIDGE, o => o === G_WATER);
    } else if (kind === 'fortress') {
      // a walled fort in front of the northern army, with bastions, a dry ditch and two gates
      const x0 = W * 0.24, x1 = W * 0.76, y0 = 12 * sy, y1 = 112 * sy, T = 4;
      each((x, y, i) => {
        const inside = x > x0 && x < x1 && y > y0 && y < y1;
        if (inside) { h[i] = h[i] * 0.3 + 2; if (g[i] === G_WATER || g[i] === G_MARSH || g[i] === G_FOREST) g[i] = G_GRASS; }
      });
      const bast = (cx: number, cy: number) => { for (let y = cy - 14; y < cy + 14; y += CELL) for (let x = cx - 14; x < cx + 14; x += CELL) { const d = Math.abs(x - cx) + Math.abs(y - cy); const k = cell(x, y); if (k >= 0 && d < 14 && d > 14 - T) g[k] = G_WALL; else if (k >= 0 && d <= 14 - T) g[k] = G_GRASS; } };
      rect(x0, y0, x1, y0 + T, G_WALL); rect(x0, y1 - T, x1, y1, G_WALL); rect(x0, y0, x0 + T, y1, G_WALL); rect(x1 - T, y0, x1, y1, G_WALL);
      rect(x0 - 10, y1 + 2, x1 + 10, y1 + 7, G_TRENCH, notWater);
      for (const [bx, by] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) bast(bx, by);
      const gx = W / 2 + rng.range(-30, 30) * sx;
      for (const x of [gx, x0 + (x1 - x0) * 0.2, x0 + (x1 - x0) * 0.8]) { rect(x - 6, y1 - T - 1, x + 6, y1 + 8, G_ROAD); }
      for (let by = y0 + 14; by < y1 - 18; by += 15) for (let bx = x0 + 16; bx < x1 - 26; bx += 18) if (rng.chance(0.55) && Math.abs(bx + 6 - gx) > 12) rect(bx, by, bx + 12, by + 10, G_TOWN);
      this.roads = [[{ x: gx, y: y1 - 6 }, { x: gx + rng.range(-20, 20), y: H / 2 }, { x: gx + rng.range(-40, 40), y: H + 10 }]];
      line(this.roads[0], 4, G_ROAD, o => o !== G_WALL && o !== G_TOWN);
      line(this.roads[0], 4, G_BRIDGE, o => o === G_WATER);
    } else if (kind === 'trenches') {
      // two zig-zag trench lines in front of each army, with no man's land churned up between them
      for (const yt of [H - 104 * sy, 104 * sy]) {
        const pts: Pt[] = []; let up = rng.chance(0.5);
        for (let x = -6; x < W + 12; x += 12) { pts.push({ x, y: yt + (up ? -5 : 5) }); up = !up; }
        line(pts, 3, G_TRENCH, notWater);
        for (let x = 30 + rng.range(0, 40); x < W; x += rng.range(60, 110) * sx) line([{ x, y: yt }, { x: x + rng.range(-10, 10), y: yt + (yt > H / 2 ? 34 : -34) }], 2, G_TRENCH, notWater);
      }
      each((x, y, i) => {
        if (y > 120 * sy && y < H - 120 * sy) {
          const n = noise(x, y, 2.6);
          if (n > 0.72) { g[i] = G_ROUGH; h[i] -= (n - 0.72) * 6; }
          else if (g[i] === G_FOREST) g[i] = G_ASH;
          if (h[i] < 0) h[i] = 0;
        }
      });
    } else if (kind === 'desert') {
      each((x, y, i) => {
        const n = noise(x, y, 1.2), m = noise(x * 1.7 + 40, y * 1.3, 2.2);
        h[i] = h[i] * 0.6 + n * 5;
        if (g[i] === G_ROUGH && m > 0.6) g[i] = G_ROCK;
        else if (g[i] !== G_ROUGH && g[i] !== G_ROAD) g[i] = G_SAND;
      });
      // an oasis: a pool with palms around it
      const ox = rng.range(0.2, 0.8) * W, oy = H / 2 + rng.range(-30, 30) * sy, r = rng.range(10, 16);
      each((x, y, i) => { const d = Math.hypot(x - ox, y - oy); if (d < r) { g[i] = G_WATER; h[i] = Math.max(0, h[i] - 1); } else if (d < r + 14 && noise(x, y, 4) > 0.35) g[i] = G_FOREST; });
      this.rivers = []; this.fords = [];
    }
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
  blocked(gt: number) { return gt === G_WATER ? !this.frozen : gt === G_WALL || gt === G_ROCK; }
  passable(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return true;  // off-map is open (fleeing)
    return !this.blocked(this.g[this.idx(x, y)]);
  }
  speedMul(x: number, y: number, mounted: boolean): number {
    switch (this.ground(x, y)) {
      case G_FOREST: return mounted ? 0.45 : 0.62;
      case G_ROUGH: return mounted ? 0.62 : 0.78;
      case G_WATER: return this.frozen ? (mounted ? 0.55 : 0.7) : 0.2;
      case G_FORD: return 0.45;
      case G_ROAD: return 1.08;
      case G_MARSH: return mounted ? 0.4 : 0.5;
      case G_SAND: return mounted ? 0.8 : 0.84;
      case G_TOWN: return mounted ? 0.5 : 0.72;
      case G_TRENCH: return mounted ? 0.35 : 0.55;
      case G_BRIDGE: return 0.95;
      case G_FIELD: return mounted ? 0.9 : 0.94;
      case G_ASH: return mounted ? 0.7 : 0.85;
      case G_WALL: case G_ROCK: return 0.15;
    }
    return 1;
  }
  // How badly this ground breaks up a formation of this class (1 = not at all)
  disorder(x: number, y: number, cls: Cls): number {
    let gt = this.ground(x, y);
    if (gt === G_ASH) gt = G_ROUGH; else if (gt === G_TOWN) gt = G_FOREST; else if (gt === G_TRENCH) gt = G_MARSH;
    else if (gt === G_WATER && this.frozen) gt = G_FORD;
    else if (gt === G_FIELD || gt === G_SAND || gt === G_BRIDGE) return cls === 'pike' ? 0.92 : 1;
    if (cls === 'line') cls = 'heavy'; else if (cls === 'light') cls = 'skirm';
    else if (cls === 'art') return gt === G_FOREST ? 0.4 : gt === G_ROUGH ? 0.7 : gt === G_MARSH ? 0.5 : gt === G_FORD || gt === G_WATER ? 0.5 : 1;
    if (gt === G_FOREST) return cls === 'skirm' ? 0.95 : cls === 'archer' ? 0.9 : cls === 'pike' ? 0.3 : cls === 'heavy' ? 0.62 : cls === 'spear' ? 0.55 : 0.45;
    if (gt === G_ROUGH) return cls === 'skirm' ? 1 : cls === 'archer' ? 0.95 : cls === 'pike' ? 0.42 : cls === 'heavy' ? 0.86 : cls === 'spear' ? 0.72 : 0.7;
    if (gt === G_FORD || gt === G_WATER) return cls === 'skirm' ? 0.8 : 0.5;
    if (gt === G_MARSH) return cls === 'pike' ? 0.4 : cls === 'skirm' ? 0.85 : 0.6;
    return 1;
  }
  // Chance multiplier to hit a man standing here with a missile or a musket ball (1 = in the open)
  cover(x: number, y: number): number { return this.cov[this.idx(x, y)] / 100; }
  // A man in a trench shows only his head and shoulders
  lowProfile(x: number, y: number): boolean { return this.ground(x, y) === G_TRENCH; }

  computeCover(x0: number, y0: number, x1: number, y1: number) {
    const { g, cov } = this;
    for (let cy = Math.max(0, y0); cy < Math.min(GH, y1); cy++) for (let cx = Math.max(0, x0); cx < Math.min(GW, x1); cx++) {
      const i = cy * GW + cx, gt = g[i];
      let c = gt === G_FOREST ? 60 : gt === G_TOWN ? 45 : gt === G_TRENCH ? 32 : gt === G_ROUGH ? 88 : gt === G_ASH ? 90 : 100;
      if (c > 40) {
        // right behind a wall: the parapet covers you
        let wall = false;
        for (let j = -2; j <= 2 && !wall; j++) for (let k = -2; k <= 2; k++) { const qx = cx + k, qy = cy + j; if (qx >= 0 && qy >= 0 && qx < GW && qy < GH && g[qy * GW + qx] === G_WALL) { wall = true; break; } }
        if (wall) c = 40;
      }
      cov[i] = c;
    }
  }

  // Line of sight between two eye points (heights above ground). Woods and towns block sight
  // except within a few metres of their edge, so troops inside stay hidden. Walls hide what is
  // behind them, except from men standing at the parapet.
  los(x0: number, y0: number, e0: number, x1: number, y1: number, e1: number): boolean {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
    if (L < 4) return true;
    const z0 = this.height(x0, y0) + e0, z1 = this.height(x1, y1) + e1;
    const steps = Math.ceil(L / 2.5);
    for (let s = 1; s < steps; s++) {
      const f = s / steps, x = x0 + dx * f, y = y0 + dy * f, d = L * f;
      let ob = this.height(x, y);
      const gt = this.ground(x, y);
      if ((gt === G_FOREST || gt === G_TOWN) && d > 7 && L - d > 7) ob += gt === G_TOWN ? 7 : 9;
      else if (gt === G_WALL && d > 5 && L - d > 5) ob += 2.6;
      if (z0 + (z1 - z0) * f < ob) return false;
    }
    return true;
  }

  // ---------- changing the ground ----------
  // Paint a brush in a circle of radius r metres. Returns the cells that changed, or null.
  paint(x: number, y: number, r: number, brush: string): Rect | null {
    const b = BRUSHES.find(q => q.key === brush); if (!b) return null;
    const { h, g } = this;
    const c0x = Math.max(0, Math.floor((x - r) / CELL)), c1x = Math.min(GW, Math.ceil((x + r) / CELL));
    const c0y = Math.max(0, Math.floor((y - r) / CELL)), c1y = Math.min(GH, Math.ceil((y + r) / CELL));
    if (c1x <= c0x || c1y <= c0y) return null;
    const base = this.height(x, y);
    let any = false;
    for (let cy = c0y; cy < c1y; cy++) for (let cx = c0x; cx < c1x; cx++) {
      const px = (cx + 0.5) * CELL, py = (cy + 0.5) * CELL, d = Math.hypot(px - x, py - y);
      if (d > r) continue;
      const i = cy * GW + cx, fall = 1 - d / r, smooth = fall * fall * (3 - 2 * fall);
      if (b.g !== undefined) {
        let t = b.g;
        if (t === G_BRIDGE && g[i] !== G_WATER && g[i] !== G_FORD && g[i] !== G_MARSH) continue;   // a bridge only spans water
        if (t === G_FORD && g[i] !== G_WATER && g[i] !== G_MARSH) t = G_FORD;
        if (g[i] === t) continue;
        if (t === G_WATER) h[i] = Math.max(0, h[i] - 0.7 * smooth);
        g[i] = t; any = true;
      } else if (brush === 'raise') { h[i] += 1.6 * smooth; any = true; }
      else if (brush === 'lower') { h[i] = Math.max(0, h[i] - 1.6 * smooth); any = true; }
      else if (brush === 'flatten') { h[i] += (base - h[i]) * 0.5 * smooth; any = true; }
      else if (brush === 'mountain') {
        h[i] += 5 * smooth; any = true;
        if (smooth > 0.55 && h[i] > 16) g[i] = G_ROCK; else if (smooth > 0.2 && g[i] === G_GRASS) g[i] = G_ROUGH;
      }
    }
    if (!any) return null;
    const rc = { x0: c0x, y0: c0y, x1: c1x, y1: c1y };
    this.changed(rc);
    return rc;
  }
  // Set cells directly (fire burning out, a blown bridge, a breach in a wall)
  setCells(cells: number[], t: number): Rect | null {
    if (!cells.length) return null;
    let x0 = GW, y0 = GH, x1 = 0, y1 = 0;
    for (const i of cells) { this.g[i] = t; const cx = i % GW, cy = (i / GW) | 0; if (cx < x0) x0 = cx; if (cy < y0) y0 = cy; if (cx + 1 > x1) x1 = cx + 1; if (cy + 1 > y1) y1 = cy + 1; }
    const rc = { x0, y0, x1, y1 };
    this.changed(rc);
    return rc;
  }
  changed(rc: Rect) {
    this.computeCover(rc.x0 - 3, rc.y0 - 3, rc.x1 + 3, rc.y1 + 3);
    this.pathCost.clear();
    this.version++;
  }
  setFrozen(v: boolean) { if (this.frozen !== v) { this.frozen = v; this.pathCost.clear(); this.version++; } }
  // a copy of a block of cells for the page to redraw
  patch(rc: Rect) {
    const w = rc.x1 - rc.x0, hh = rc.y1 - rc.y0, g = new Uint8Array(w * hh), h = new Float32Array(w * hh);
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const i = (rc.y0 + y) * GW + rc.x0 + x; g[y * w + x] = this.g[i]; h[y * w + x] = this.h[i]; }
    return { ...rc, g, h };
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
        if (this.blocked(gt)) { water++; continue; }
        if (gt === G_FORD) { ford++; sum += 3; continue; }
        if (gt === G_BRIDGE) { ford++; sum += 1; continue; }
        sum += groundCost(gt === G_WATER ? G_MARSH : gt, cls);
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
    const fs = new Float32Array(N).fill(1e9);
    // a binary heap of open nodes ordered by f
    const heap: number[] = [];
    const push = (k: number) => { heap.push(k); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (fs[heap[p]] <= fs[heap[i]]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && fs[heap[l]] < fs[heap[m]]) m = l; if (r < heap.length && fs[heap[r]] < fs[heap[m]]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    gs[start] = 0;
    const hfn = (k: number) => { const dx = Math.abs(k % PW - gx), dy = Math.abs(Math.floor(k / PW) - gy); return (dx + dy + (1.414 - 2) * Math.min(dx, dy)) * 0.9; };
    fs[start] = hfn(start); push(start);
    let found = false, iter = 0;
    const cap = Math.max(6000, N);
    // the small table keeps its original open list (same paths, same replays); bigger tables need the heap
    const small = N <= 2400, open: number[] = [start];
    while ((small ? open.length : heap.length) && iter++ < cap) {
      let cur: number;
      if (small) { let bi = 0; for (let i = 1; i < open.length; i++) if (fs[open[i]] < fs[open[bi]]) bi = i; cur = open[bi]; open[bi] = open[open.length - 1]; open.pop(); }
      else cur = pop();
      if (cur === goal) { found = true; break; }
      if (closed[cur]) continue; closed[cur] = 1;
      const cx = cur % PW, cy = Math.floor(cur / PW);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= PW || ny >= PH) continue;
        const nk = ny * PW + nx; if (closed[nk] || c[nk] < 0) continue;
        if (dx && dy && (c[cy * PW + nx] < 0 || c[ny * PW + cx] < 0)) continue;
        const ng = gs[cur] + (dx && dy ? 1.414 : 1) * (c[cur] + c[nk]) * 0.5;
        if (ng < gs[nk]) { gs[nk] = ng; from[nk] = cur; fs[nk] = ng + hfn(nk); if (small) open.push(nk); else push(nk); }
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
      if (this.blocked(gt)) return false;
      const pk = Math.floor(y / PG) * PW + Math.floor(x / PG);
      if (pk >= 0 && pk < c.length && (c[pk] < 0 || c[pk] > base * 1.6)) return false;
    }
    return true;
  }
}

function groundCost(gt: number, cls: Cls): number {
  if (cls === 'line') cls = 'heavy'; else if (cls === 'light') cls = 'skirm';
  if (gt === G_ASH) gt = G_ROUGH;
  if (cls === 'art') return gt === G_FOREST ? 8 : gt === G_ROUGH ? 3 : gt === G_MARSH ? 6 : gt === G_ROAD ? 0.7 : gt === G_TOWN ? 4 : gt === G_TRENCH ? 9 : gt === G_SAND ? 1.6 : 1;
  switch (gt) {
    case G_FOREST: return cls === 'pike' ? 7 : cls === 'skirm' ? 1.3 : cls === 'archer' ? 1.5 : cls === 'heavy' ? 2.6 : cls === 'spear' ? 3 : 3.6;
    case G_ROUGH: return cls === 'pike' ? 4.5 : cls === 'skirm' ? 1 : cls === 'archer' ? 1.1 : cls === 'heavy' ? 1.3 : cls === 'spear' ? 1.6 : 1.7;
    case G_MARSH: return cls === 'pike' ? 5 : 3;
    case G_ROAD: return 0.9;
    case G_TOWN: return cls === 'pike' ? 6 : cls === 'cav' || cls === 'cmd' ? 3.2 : cls === 'skirm' ? 1.2 : 1.8;
    case G_TRENCH: return cls === 'cav' || cls === 'cmd' ? 5 : 2.2;
    case G_SAND: return 1.25;
    case G_FIELD: return 1.05;
  }
  return 1;
}
