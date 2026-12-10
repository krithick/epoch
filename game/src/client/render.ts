// Canvas renderer: the tabletop, the miniatures, missiles, couriers and the AI overlays.
import * as D from '../sim/data';
import { TYPES, MAP_W, MAP_H, CELL, GW, GH } from '../sim/data';
import { sprite, courierSprite, gunSprite, PX } from './sprites';

export interface Static {
  seed: number; kind: string; player: number; cultures: number[]; wind: { x: number; y: number }; smokeW: number; smokeH: number;
  terrain: { h: Float32Array; g: Uint8Array; rivers: { x: number; y: number }[][]; riverW: number; fords: { x: number; y: number; r: number }[]; roads: { x: number; y: number }[][] };
  agents: { n: number; type: Uint8Array; unit: Int16Array; side: Int8Array; rank: Uint8Array; jx: Float32Array; names: string[] };
  units: { id: number; name: string; side: number; ti: number; role: number; initial: number; members: number[] }[];
}
export interface Snap {
  t: number; phase: string; ag: Float32Array; un: Float32Array; pr: Float32Array; co: Float32Array; gu: Float32Array; sm: Uint8Array | null;
  ev: any[]; gen: any[]; bel: Float32Array[]; log: any[]; thr?: Float32Array; insA?: any; insU?: any; speed: number; paused: boolean;
}
export const UN = 23, AG = 7, GU = 7;

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; kind: number }

const TPX = 4;                      // terrain texture pixels per metre

export class Renderer {
  cv: HTMLCanvasElement; g: CanvasRenderingContext2D; dpr = 1; W = 0; H = 0;
  cam = { x: MAP_W / 2, y: MAP_H / 2, z: 2 };
  st: Static | null = null;
  terrainCv: HTMLCanvasElement | null = null; canopyCv: HTMLCanvasElement | null = null;
  prev: Snap | null = null; cur: Snap | null = null; arrival = 0; interval = 100;
  parts: Particle[] = [];
  opts = { plans: true, labels: true, threat: false, view: -1 };
  selUnit = -1; selAgent = -1; hoverUnit = -1; targetHint = -1;
  dragFace: { x0: number; y0: number; x1: number; y1: number } | null = null;
  deployZone: { x0: number; x1: number; y0: number; y1: number } | null = null;
  private lastFrame = 0;
  private grain: CanvasPattern | null = null;
  private smokeCv: HTMLCanvasElement | null = null; private smokeOn = false; private puff: HTMLCanvasElement | null = null;

  constructor(cv: HTMLCanvasElement) {
    this.cv = cv; this.g = cv.getContext('2d')!;
    this.resize();
  }

  resize() {
    const r = this.cv.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = Math.max(1, r.width); this.H = Math.max(1, r.height);
    this.cv.width = Math.round(this.W * this.dpr); this.cv.height = Math.round(this.H * this.dpr);
  }

  fit() {
    const z = Math.min(this.W / (MAP_W + 24), this.H / (MAP_H + 24));
    this.cam = { x: MAP_W / 2, y: MAP_H / 2, z };
  }
  clampCam() {
    const minZ = Math.min(this.W / (MAP_W + 200), this.H / (MAP_H + 200));
    this.cam.z = Math.max(minZ, Math.min(26, this.cam.z));
    this.cam.x = Math.max(-40, Math.min(MAP_W + 40, this.cam.x));
    this.cam.y = Math.max(-40, Math.min(MAP_H + 40, this.cam.y));
  }
  toWorld(sx: number, sy: number) { return { x: (sx - this.W / 2) / this.cam.z + this.cam.x, y: (sy - this.H / 2) / this.cam.z + this.cam.y }; }
  toScreen(x: number, y: number) { return { x: (x - this.cam.x) * this.cam.z + this.W / 2, y: (y - this.cam.y) * this.cam.z + this.H / 2 }; }

  culture(side: number) { return D.CULTURES[this.st ? this.st.cultures[side] : side]; }
  rgb(side: number, light = true) { const h = this.culture(side)[light ? 'light' : 'color']; const n = parseInt(h.slice(1), 16); return `${n >> 16},${(n >> 8) & 255},${n & 255}`; }

  setStatic(st: Static) {
    this.st = st; this.prev = this.cur = null; this.parts = []; this.smokeOn = false;
    this.buildTerrain();
  }

  pushSnap(s: Snap, now: number) {
    if (this.cur) {
      const dt = now - this.arrival;
      if (dt > 5 && dt < 1000) this.interval = this.interval * 0.8 + dt * 0.2;
    }
    this.prev = this.cur; this.cur = s; this.arrival = now;
    const wx = this.st ? this.st.wind.x : 0, wy = this.st ? this.st.wind.y : 0;
    for (const e of s.ev) {
      if (e.k === 'hit') this.burst(e.x, e.y, e.b ? 1 : 0);
      else if (e.k === 'fire') {
        // a musket shot: a flash at the muzzle and a puff of white smoke that drifts downwind
        if (this.parts.length > 1800) continue;
        this.parts.push({ x: e.x, y: e.y, vx: Math.cos(e.f), vy: Math.sin(e.f), life: 0, max: 0.13, kind: 3 });
        this.parts.push({ x: e.x + Math.cos(e.f) * 0.5, y: e.y + Math.sin(e.f) * 0.5, vx: Math.cos(e.f) * 1.4 + wx * 0.5, vy: Math.sin(e.f) * 1.4 + wy * 0.5, life: 0, max: 2.6 + Math.random(), kind: 4 });
      } else if (e.k === 'boom') {
        const n = e.c ? 3 : 4;
        this.parts.push({ x: e.x, y: e.y, vx: Math.cos(e.f), vy: Math.sin(e.f), life: 0, max: 0.2, kind: 5 });
        for (let k = 0; k < n; k++) this.parts.push({ x: e.x + Math.cos(e.f) * (1 + k), y: e.y + Math.sin(e.f) * (1 + k), vx: Math.cos(e.f) * (4 - k) + wx * 0.5 + (Math.random() - 0.5), vy: Math.sin(e.f) * (4 - k) + wy * 0.5 + (Math.random() - 0.5), life: 0, max: 4 + Math.random() * 2, kind: 6 });
        if (e.c) for (let k = 0; k < 14; k++) { const a = e.f + (Math.random() - 0.5) * 0.3, sp = 40 + Math.random() * 40; this.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.35, kind: 1 }); }
      } else if (e.k === 'graze') {
        // round shot striking the turf throws up earth
        for (let k = 0; k < (e.b ? 7 : 4); k++) { const a = Math.random() * 6.28, sp = 1 + Math.random() * 3; this.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.8 + Math.random() * 0.5, kind: 7 }); }
      }
    }
    // the powder smoke hanging over the field, one texel per 8 m cell, smoothed when drawn
    if (s.sm && this.st) {
      const W = this.st.smokeW, H = this.st.smokeH;
      if (!this.smokeCv) { this.smokeCv = document.createElement('canvas'); this.smokeCv.width = W; this.smokeCv.height = H; }
      const c = this.smokeCv.getContext('2d')!, img = c.createImageData(W, H), d = img.data;
      let any = false;
      for (let k = 0; k < W * H; k++) { const v = s.sm[k]; d[k * 4] = 236; d[k * 4 + 1] = 232; d[k * 4 + 2] = 222; d[k * 4 + 3] = Math.min(200, v * 0.85); if (v > 2) any = true; }
      c.putImageData(img, 0, 0); this.smokeOn = any;
    } else this.smokeOn = false;
  }

  burst(x: number, y: number, kind: number) {
    if (this.parts.length > 1800) return;
    const n = kind === 1 ? 5 : 4;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, sp = (kind === 1 ? 3 : 1.6) * (0.5 + Math.random());
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: kind === 1 ? 0.25 : 0.4, kind });
    }
  }

  // ---------------- terrain texture ----------------
  private buildTerrain() {
    const st = this.st!, T = st.terrain;
    const w = MAP_W * TPX, h = MAP_H * TPX;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d')!;
    const img = g.createImageData(w, h), d = img.data;
    const H = (x: number, y: number) => {
      const fx = x / CELL - 0.5, fy = y / CELL - 0.5; const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const at = (cx: number, cy: number) => T.h[(cy < 0 ? 0 : cy >= GH ? GH - 1 : cy) * GW + (cx < 0 ? 0 : cx >= GW ? GW - 1 : cx)];
      const a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), e = at(ix + 1, iy + 1);
      return a + (b - a) * tx + (c - a) * ty + (a - b - c + e) * tx * ty;
    };
    const G = (x: number, y: number) => T.g[Math.min(GH - 1, Math.max(0, Math.floor(y / CELL))) * GW + Math.min(GW - 1, Math.max(0, Math.floor(x / CELL)))];
    const STEP = 2.4;
    const base: Record<number, number[]> = {
      [D.G_GRASS]: [86, 117, 62], [D.G_FOREST]: [58, 86, 46], [D.G_ROUGH]: [112, 112, 76], [D.G_WATER]: [52, 96, 112],
      [D.G_FORD]: [120, 124, 98], [D.G_ROAD]: [170, 146, 102], [D.G_MARSH]: [88, 104, 70],
    };
    for (let py = 0; py < h; py++) {
      const y = (py + 0.5) / TPX;
      for (let px = 0; px < w; px++) {
        const x = (px + 0.5) / TPX;
        const z = H(x, y), lv = Math.floor(z / STEP);
        const gt = G(x, y);
        const c = base[gt];
        // felt fibre noise
        let n = ((px * 73856093) ^ (py * 19349663)) >>> 0; n = (n % 1000) / 1000;
        let k = 1 + lv * 0.055 + (n - 0.5) * 0.07;
        // stepped foam terrain: shadowed lower edge, lit upper edge
        const lvSE = Math.floor(H(x + 0.5, y + 0.5) / STEP), lvNW = Math.floor(H(x - 0.5, y - 0.5) / STEP);
        if (lvSE < lv) k *= 1.16; else if (lvNW > lv) k *= 0.68;
        const o = (py * w + px) * 4;
        d[o] = Math.min(255, c[0] * k); d[o + 1] = Math.min(255, c[1] * k); d[o + 2] = Math.min(255, c[2] * k); d[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    g.scale(TPX, TPX);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const rnd = mulberry(st.seed ^ 0xabc);
    // roads
    for (const r of T.roads) {
      path(g, r); g.strokeStyle = 'rgba(90,70,40,0.5)'; g.lineWidth = 5.6; g.stroke();
      path(g, r); g.strokeStyle = '#b49a68'; g.lineWidth = 4.6; g.stroke();
      path(g, r); g.strokeStyle = 'rgba(120,96,60,0.35)'; g.lineWidth = 0.25; g.setLineDash([2, 3]); g.stroke(); g.setLineDash([]);
    }
    // rivers: painted resin
    for (const r of T.rivers) {
      path(g, r); g.strokeStyle = '#5e4a30'; g.lineWidth = T.riverW + 2.4; g.stroke();
      path(g, r); g.strokeStyle = '#2c5a6e'; g.lineWidth = T.riverW; g.stroke();
      path(g, r); g.strokeStyle = '#3f7790'; g.lineWidth = T.riverW * 0.62; g.stroke();
      path(g, r); g.strokeStyle = 'rgba(190,225,235,0.35)'; g.lineWidth = 0.35; g.setLineDash([3, 7]); g.stroke(); g.setLineDash([]);
    }
    for (const f of T.fords) {
      g.fillStyle = 'rgba(176,164,124,0.85)'; g.beginPath(); g.ellipse(f.x, f.y, f.r, f.r * 0.8, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(70,120,140,0.45)'; g.beginPath(); g.ellipse(f.x, f.y, f.r * 0.9, f.r * 0.7, 0, 0, 7); g.fill();
      for (let k = 0; k < 40; k++) { const a = rnd() * 6.28, rr = Math.sqrt(rnd()) * f.r * 0.85; stone(g, f.x + Math.cos(a) * rr, f.y + Math.sin(a) * rr * 0.8, 0.25 + rnd() * 0.35); }
    }
    // broken ground, marsh, forest floor details
    for (let cy = 0; cy < GH; cy++) for (let cx = 0; cx < GW; cx++) {
      const gt = T.g[cy * GW + cx], x = (cx + 0.5) * CELL, y = (cy + 0.5) * CELL;
      if (gt === D.G_ROUGH && rnd() < 0.55) stone(g, x + (rnd() - 0.5) * 2, y + (rnd() - 0.5) * 2, 0.25 + rnd() * 0.5);
      if (gt === D.G_ROUGH && rnd() < 0.25) tuft(g, x + (rnd() - 0.5) * 2, y + (rnd() - 0.5) * 2, rnd);
      if (gt === D.G_MARSH) {
        if (rnd() < 0.3) { g.fillStyle = 'rgba(70,110,120,0.55)'; g.beginPath(); g.ellipse(x + (rnd() - 0.5) * 2, y + (rnd() - 0.5) * 2, 0.6 + rnd(), 0.4 + rnd() * 0.5, rnd() * 3, 0, 7); g.fill(); }
        if (rnd() < 0.5) { g.strokeStyle = '#3f5a2a'; g.lineWidth = 0.12; g.beginPath(); for (let k = 0; k < 3; k++) { const rx = x + (rnd() - 0.5) * 2, ry = y + (rnd() - 0.5) * 2; g.moveTo(rx, ry); g.lineTo(rx + (rnd() - 0.5) * 0.4, ry - 0.7); } g.stroke(); }
      }
      if (gt === D.G_FOREST && rnd() < 0.4) { g.fillStyle = rnd() < 0.5 ? 'rgba(120,90,40,0.35)' : 'rgba(40,60,30,0.5)'; g.beginPath(); g.arc(x + (rnd() - 0.5) * 2, y + (rnd() - 0.5) * 2, 0.3, 0, 7); g.fill(); }
    }
    // board edge bevel
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.2; g.strokeRect(0.6, 0.6, MAP_W - 1.2, MAP_H - 1.2);
    this.terrainCv = cv;

    // model trees on their own layer, drawn above the troops
    const cc = document.createElement('canvas'); cc.width = w; cc.height = h;
    const c2 = cc.getContext('2d')!; c2.scale(TPX, TPX);
    const trees: { x: number; y: number; r: number }[] = [];
    for (let y = 2; y < MAP_H; y += 4.2) for (let x = 2; x < MAP_W; x += 4.2) {
      const tx = x + (rnd() - 0.5) * 3, ty = y + (rnd() - 0.5) * 3;
      if (G(tx, ty) === D.G_FOREST && rnd() < 0.8) trees.push({ x: tx, y: ty, r: 1.8 + rnd() * 1.4 });
      else if (G(tx, ty) === D.G_GRASS && rnd() < 0.0035) trees.push({ x: tx, y: ty, r: 1.6 + rnd() * 1.2 });
    }
    for (const t of trees) { c2.fillStyle = 'rgba(0,0,0,0.28)'; c2.beginPath(); c2.arc(t.x + 0.9, t.y + 1.1, t.r, 0, 7); c2.fill(); }
    for (const t of trees) {
      const gr = c2.createRadialGradient(t.x - t.r * 0.35, t.y - t.r * 0.4, t.r * 0.1, t.x, t.y, t.r);
      const hue = rnd();
      gr.addColorStop(0, hue < 0.5 ? '#7c9a4e' : '#6f8f48'); gr.addColorStop(1, hue < 0.5 ? '#2f4a24' : '#26401f');
      c2.fillStyle = gr; c2.beginPath(); c2.arc(t.x, t.y, t.r, 0, 7); c2.fill();
      c2.fillStyle = 'rgba(170,200,110,0.25)';
      for (let k = 0; k < 3; k++) { c2.beginPath(); c2.arc(t.x - t.r * 0.3 + rnd() * t.r * 0.5, t.y - t.r * 0.3 + rnd() * t.r * 0.5, t.r * 0.28, 0, 7); c2.fill(); }
    }
    this.canopyCv = cc;
  }

  // ---------------- frame ----------------
  frame(now: number) {
    const g = this.g, st = this.st, cur = this.cur;
    const dtF = Math.min(0.1, (now - (this.lastFrame || now)) / 1000); this.lastFrame = now;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = '#17120e'; g.fillRect(0, 0, this.W, this.H);
    if (!st || !this.terrainCv) return;
    const z = this.cam.z;
    g.setTransform(this.dpr * z, 0, 0, this.dpr * z, this.dpr * (this.W / 2 - this.cam.x * z), this.dpr * (this.H / 2 - this.cam.y * z));
    // the table and its wooden frame
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(-6, -4, MAP_W + 16, MAP_H + 16);
    const wood = g.createLinearGradient(0, -8, 0, MAP_H + 8); wood.addColorStop(0, '#6b4528'); wood.addColorStop(0.5, '#5a391f'); wood.addColorStop(1, '#4a2e18');
    g.fillStyle = wood; g.fillRect(-8, -8, MAP_W + 16, MAP_H + 16);
    g.strokeStyle = 'rgba(255,220,170,0.18)'; g.lineWidth = 0.5; g.strokeRect(-7.5, -7.5, MAP_W + 15, MAP_H + 15);
    g.imageSmoothingEnabled = true; (g as any).imageSmoothingQuality = 'high';
    g.drawImage(this.terrainCv, 0, 0, MAP_W, MAP_H);
    if (z > 6) {
      if (!this.grain) this.grain = makeGrain(g);
      g.globalAlpha = Math.min(1, (z - 6) / 6); g.fillStyle = this.grain;
      const v0 = this.toWorld(0, 0), v1 = this.toWorld(this.W, this.H);
      const x0 = Math.max(0, v0.x), y0 = Math.max(0, v0.y), x1 = Math.min(MAP_W, v1.x), y1 = Math.min(MAP_H, v1.y);
      if (x1 > x0 && y1 > y0) g.fillRect(x0, y0, x1 - x0, y1 - y0);
      g.globalAlpha = 1;
    }
    if (this.deployZone) {
      const d = this.deployZone;
      g.fillStyle = 'rgba(240,230,190,0.08)'; g.fillRect(d.x0 - 60, d.y0, d.x1 - d.x0 + 120, d.y1 - d.y0);
      g.strokeStyle = 'rgba(240,230,190,0.6)'; g.lineWidth = 0.6; g.setLineDash([3, 3]); g.strokeRect(d.x0 - 60, d.y0, d.x1 - d.x0 + 120, d.y1 - d.y0); g.setLineDash([]);
    }
    if (!cur) return;
    if (this.opts.threat && cur.thr) this.drawThreat(cur.thr);

    const prev = this.prev && this.prev.ag.length === cur.ag.length ? this.prev : cur;
    const a = Math.max(0, Math.min(1, (now - this.arrival) / Math.max(30, this.interval)));
    const A = st.agents, n = A.n;
    const view = this.opts.view;
    const unitVis = (uid: number) => {
      if (view < 0) return true;
      const s = st.units[uid].side; if (s === view) return true;
      return cur.un[uid * UN + 10 + view] > 0;
    };
    const X = new Float32Array(n), Y = new Float32Array(n), F = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const o = i * AG;
      const act = cur.ag[o + 5];
      if (act >= D.A_DEAD && prev.ag[o + 5] >= D.A_DEAD) { X[i] = cur.ag[o]; Y[i] = cur.ag[o + 1]; F[i] = cur.ag[o + 2]; continue; }
      X[i] = prev.ag[o] + (cur.ag[o] - prev.ag[o]) * a; Y[i] = prev.ag[o + 1] + (cur.ag[o + 1] - prev.ag[o + 1]) * a;
      let df = cur.ag[o + 2] - prev.ag[o + 2]; while (df > Math.PI) df -= 2 * Math.PI; while (df < -Math.PI) df += 2 * Math.PI;
      F[i] = prev.ag[o + 2] + df * a;
    }
    const detail = z >= 5.5;

    // casualties first: tipped-over minis lie under the living
    for (let i = 0; i < n; i++) {
      const o = i * AG; if (cur.ag[o + 5] !== D.A_DEAD) continue;
      if (detail) {
        const t = cur.ag[o + 4];
        this.drawMini(i, X[i], Y[i], F[i] + (t < 0.35 ? (0.35 - t) * 3 : 0), D.P_DEAD, 0, 0);
      } else { g.fillStyle = `rgba(${this.rgb(st.agents.side[i], false)},0.5)`; g.fillRect(X[i] - 0.4, Y[i] - 0.4, 0.8, 0.8); }
    }
    // selected / hovered formation footprints and plans
    if (this.opts.plans) this.drawPlans(cur, unitVis);
    for (const uid of [this.hoverUnit, this.selUnit]) if (uid >= 0) this.drawFootprint(cur, uid, uid === this.selUnit);
    if (this.targetHint >= 0) this.drawFootprint(cur, this.targetHint, false, '#f0d070');

    // guns under their crews
    this.drawGuns(cur, unitVis);

    // the living
    const shafts: number[] = [], tips: number[] = [];
    for (let i = 0; i < n; i++) {
      const o = i * AG, act = cur.ag[o + 5];
      if (act >= D.A_DEAD) continue;
      const uid = A.unit[i];
      if (!unitVis(uid)) continue;
      const pose = cur.ag[o + 3], pt = cur.ag[o + 4] + a * 0.1;
      const T = TYPES[A.type[i]];
      const fx = Math.cos(F[i]), fy = Math.sin(F[i]);
      let lunge = 0;
      if (pose === D.P_ATTACK && pt < 0.45) lunge = Math.sin(pt / 0.45 * Math.PI) * (T.mounted ? 0.35 : 0.22);
      let bob = 0;
      if (pose === D.P_WALK) bob = Math.sin(now / 90 + i) * 0.04;
      if (pose === D.P_CHARGE) bob = Math.sin(now / 60 + i) * 0.06;
      const x = X[i] + fx * lunge - fy * bob, y = Y[i] + fy * lunge + fx * bob;
      if (detail) this.drawMini(i, x, y, F[i], pose, pt, act);
      else {
        g.save(); g.translate(x, y); g.rotate(F[i]);
        g.fillStyle = act === D.A_FLEE ? '#d8d0c0' : this.culture(A.side[i]).color;
        if (T.mounted) g.fillRect(-1.1, -0.5, 2.2, 1.0); else g.fillRect(-0.45, -0.42, 0.9, 0.84);
        g.restore();
      }
      // long weapons
      if (act === D.A_FLEE || act === D.A_SURRENDER || act === D.A_RALLY && T.cls === 'pike') continue;
      const rk = cur.ag[o + 6];
      if (T.cls === 'pike') {
        // pikes in the block stay levelled along the block's facing, whatever the man is doing
        let px = fx, py = fy;
        if (rk < 9) { const uf = cur.un[uid * UN + 2]; px = Math.cos(uf); py = Math.sin(uf); }
        if (rk < 4 || act === D.A_BRACE) {
          const L = 4.6 + lunge;
          shafts.push(x - px * 1.0 - py * 0.18, y - py * 1.0 + px * 0.18, x + px * L, y + py * L);
          tips.push(x + px * L, y + py * L, x + px * (L + 0.35), y + py * (L + 0.35));
        } else {
          // rear ranks hold their pikes upright: from above, a short stub
          shafts.push(x + px * 0.1, y + py * 0.1, x + px * 0.55, y + py * 0.55);
          tips.push(x + px * 0.55, y + py * 0.55, x + px * 0.7, y + py * 0.7);
        }
      } else if (T.long) {
        const L = T.long + lunge * 1.5, sx = -fy * 0.26, sy = fx * 0.26;
        shafts.push(x - fx * 0.7 + sx, y - fy * 0.7 + sy, x + fx * L + sx, y + fy * L + sy);
        tips.push(x + fx * L + sx, y + fy * L + sy, x + fx * (L + 0.3) + sx, y + fy * (L + 0.3) + sy);
      }
    }
    const strokeSegs = (arr: number[], col: string, w: number) => {
      if (!arr.length) return;
      g.beginPath(); for (let k = 0; k < arr.length; k += 4) { g.moveTo(arr[k], arr[k + 1]); g.lineTo(arr[k + 2], arr[k + 3]); }
      g.strokeStyle = col; g.lineWidth = w; g.stroke();
    };
    g.lineCap = 'round';
    strokeSegs(shafts, 'rgba(40,26,14,0.35)', 0.13);
    strokeSegs(shafts, '#7a5a34', 0.075);
    strokeSegs(tips, '#d6dadd', 0.09);

    // missiles: a shadow on the felt and the missile above it
    const pr = cur.pr;
    for (let k = 0; k < pr.length; k += 9) {
      const T = pr[k + 5], fr = Math.min(1, (pr[k + 4] + a * 0.1) / T);
      const x0 = pr[k], y0 = pr[k + 1], x1 = pr[k + 2], y1 = pr[k + 3], peak = pr[k + 8], kind = pr[k + 6];
      if (kind === D.K_BALL) { this.drawBall(x0, y0, x1, y1, fr, peak); continue; }
      const x = x0 + (x1 - x0) * fr, y = y0 + (y1 - y0) * fr, hgt = 4 * peak * fr * (1 - fr);
      const dl = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / dl, uy = (y1 - y0) / dl;
      const len = kind === D.K_ARROW ? 0.9 : 1.7;
      const slope = 4 * peak * (1 - 2 * fr) / dl * 0.45;
      g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 0.08;
      g.beginPath(); g.moveTo(x - ux * len / 2, y - uy * len / 2); g.lineTo(x + ux * len / 2, y + uy * len / 2); g.stroke();
      const hy = y - hgt * 0.45;
      g.strokeStyle = kind === D.K_ARROW ? '#3a2a1a' : '#5a3e22'; g.lineWidth = kind === D.K_ARROW ? 0.07 : 0.11;
      g.beginPath(); g.moveTo(x - ux * len / 2, hy - uy * len / 2 + slope * len / 2); g.lineTo(x + ux * len / 2, hy + uy * len / 2 - slope * len / 2); g.stroke();
      g.strokeStyle = '#d6dadd'; g.lineWidth = 0.09; g.beginPath(); g.moveTo(x + ux * len / 2, hy + uy * len / 2 - slope * len / 2); g.lineTo(x + ux * (len / 2 + 0.2), hy + uy * (len / 2 + 0.2) - slope * (len / 2 + 0.2)); g.stroke();
    }

    // particles: sparks off shields and bronze, dust from hooves
    for (let i = 0; i < n; i++) {
      const T = TYPES[A.type[i]]; if (!T.mounted) continue;
      const o = i * AG; if (cur.ag[o + 3] !== D.P_CHARGE || Math.random() > 0.25 || this.parts.length > 500) continue;
      this.parts.push({ x: X[i] - Math.cos(F[i]) * 1.2, y: Y[i] - Math.sin(F[i]) * 1.2, vx: (Math.random() - 0.5), vy: (Math.random() - 0.5), life: 0, max: 1.2, kind: 2 });
    }
    const keep: Particle[] = [];
    for (const p of this.parts) {
      p.life += dtF; if (p.life > p.max) continue; keep.push(p);
      p.x += p.vx * dtF; p.y += p.vy * dtF;
      const f = p.life / p.max;
      if (p.kind === 2) { g.fillStyle = `rgba(180,160,120,${0.35 * (1 - f)})`; g.beginPath(); g.arc(p.x, p.y, 0.6 + f * 1.4, 0, 7); g.fill(); }
      else if (p.kind === 3 || p.kind === 5) {
        // muzzle flash: a short cone of orange fire
        const big = p.kind === 5 ? 2.4 : 1, L = (0.9 + f * 0.4) * big, ux = p.vx, uy = p.vy;
        g.fillStyle = `rgba(255,${200 - f * 80},90,${1 - f})`;
        g.beginPath(); g.moveTo(p.x - uy * 0.12 * big, p.y + ux * 0.12 * big); g.lineTo(p.x + ux * L, p.y + uy * L); g.lineTo(p.x + uy * 0.12 * big, p.y - ux * 0.12 * big); g.fill();
        g.fillStyle = `rgba(255,250,210,${0.9 * (1 - f)})`; g.beginPath(); g.arc(p.x, p.y, 0.18 * big, 0, 7); g.fill();
      } else if (p.kind === 4 || p.kind === 6) {
        // powder smoke puff: grows, slows and fades
        p.vx *= 1 - dtF * 1.6; p.vy *= 1 - dtF * 1.6;
        const r = (p.kind === 6 ? 2.2 + f * 6 : 0.6 + f * 2.2), al = (p.kind === 6 ? 0.85 : 0.7) * (1 - f) * Math.min(1, p.life * 8);
        if (!this.puff) this.puff = makePuff();
        g.globalAlpha = al; g.drawImage(this.puff, p.x - r, p.y - r, r * 2, r * 2); g.globalAlpha = 1;
      } else if (p.kind === 7) {
        p.vx *= 1 - dtF * 3; p.vy *= 1 - dtF * 3;
        g.fillStyle = `rgba(92,70,44,${0.8 * (1 - f)})`; g.beginPath(); g.arc(p.x, p.y, 0.18 + f * 0.25, 0, 7); g.fill();
      }
      else { g.strokeStyle = p.kind === 1 ? `rgba(255,236,170,${1 - f})` : `rgba(240,220,200,${0.8 * (1 - f)})`; g.lineWidth = 0.07; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.06, p.y - p.vy * 0.06); g.stroke(); }
    }
    this.parts = keep;

    // trees above the troops
    if (this.canopyCv) { g.globalAlpha = 0.82; g.drawImage(this.canopyCv, 0, 0, MAP_W, MAP_H); g.globalAlpha = 1; }
    // the bank of powder smoke over everything
    if (this.smokeOn && this.smokeCv) { g.imageSmoothingEnabled = true; g.drawImage(this.smokeCv, 0, 0, MAP_W, MAP_H); }

    // couriers
    const co = cur.co;
    for (let k = 0; k < co.length; k += 5) {
      const side = co[k + 2];
      if (view >= 0 && side !== view) continue;
      const x = co[k], y = co[k + 1], tx = co[k + 3], ty = co[k + 4];
      g.strokeStyle = 'rgba(245,235,200,0.55)'; g.lineWidth = Math.max(0.25, 1.2 / z); g.setLineDash([1.2, 1.4]);
      g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]);
      const ang = Math.atan2(ty - y, tx - x);
      if (z >= 3) {
        const s = courierSprite(st.cultures[side]); const sc = 1 / PX;
        g.save(); g.translate(x, y); g.rotate(ang); g.drawImage(s, -s.width / 2 * sc, -s.height / 2 * sc, s.width * sc, s.height * sc); g.restore();
      } else { g.fillStyle = '#f3e9cc'; g.strokeStyle = '#3a2a18'; g.lineWidth = 1 / z; g.beginPath(); g.arc(x, y, 3 / z, 0, 7); g.fill(); g.stroke(); }
    }

    // ghosts: where a general believes unseen enemy units to be
    if (view >= 0 && cur.bel[view]) this.drawGhosts(cur, view);
    if (this.opts.labels) this.drawLabels(cur, unitVis);
    if (this.dragFace) {
      const d = this.dragFace; g.strokeStyle = '#f3e9cc'; g.lineWidth = 2 / z * 1.2;
      g.beginPath(); g.moveTo(d.x0, d.y0); g.lineTo(d.x1, d.y1); g.stroke(); arrowHead(g, d.x0, d.y0, d.x1, d.y1, 10 / z);
    }
  }

  private drawMini(i: number, x: number, y: number, f: number, pose: number, pt: number, act: number) {
    const st = this.st!, g = this.g;
    const s = sprite(st.agents.type[i], st.agents.rank[i], pose);
    const sc = 1 / PX;
    g.save(); g.translate(x, y); g.rotate(f);
    g.drawImage(s, -s.width / 2 * sc, -s.height / 2 * sc, s.width * sc, s.height * sc);
    if (pose === D.P_HIT && pt < 0.3) { g.fillStyle = `rgba(255,60,40,${0.45 * (1 - pt / 0.3)})`; g.beginPath(); g.arc(0, 0, 0.5, 0, 7); g.fill(); }
    if (i === this.selAgent) { g.strokeStyle = '#ffe9a0'; g.lineWidth = 0.12; g.beginPath(); g.arc(0, 0, TYPES[st.agents.type[i]].mounted ? 1.4 : 0.7, 0, 7); g.stroke(); }
    g.restore();
  }

  private footprint(cur: Snap, uid: number) {
    const o = uid * UN, T = TYPES[this.st!.units[uid].ti];
    const cx = cur.un[o], cy = cur.un[o + 1], f = cur.un[o + 2], files = cur.un[o + 8], ranks = cur.un[o + 9];
    if (T.gun) return { cx: cx + Math.cos(f) * 2, cy: cy + Math.sin(f) * 2, f, w: (T.gun.n - 1) * T.gun.spacing + 4, dep: 7 };
    if (cur.un[o + 20] === D.F_SQUARE) {
      // a square: the unit's anchor is the middle of its front face
      const H = (files / 4) / 2 * T.spacing + 0.6, side = 2 * H + 1.2;
      return { cx: cx + Math.cos(f) * 0.6, cy: cy + Math.sin(f) * 0.6, f, w: side, dep: side };
    }
    const w = (files - 1) * T.spacing + 2 * T.radius + 1, dep = (ranks - 1) * T.rowGap + 2 * T.radius + 1;
    return { cx, cy, f, w, dep };
  }

  private drawFootprint(cur: Snap, uid: number, sel: boolean, col?: string) {
    const g = this.g, st = this.st!; const o = uid * UN;
    if (cur.un[o + 3] === D.U_GONE || cur.un[o + 18] === 0) return;
    const fp = this.footprint(cur, uid);
    const state = cur.un[o + 3];
    g.save();
    if (state === D.U_ROUTING || state === D.U_SHATTERED) {
      g.translate(cur.un[o + 6], cur.un[o + 7]);
      g.strokeStyle = col || '#f3e9cc'; g.lineWidth = 2 / this.cam.z; g.setLineDash([4 / this.cam.z, 4 / this.cam.z]);
      g.beginPath(); g.arc(0, 0, 12, 0, 7); g.stroke(); g.restore(); return;
    }
    g.translate(fp.cx, fp.cy); g.rotate(fp.f);
    g.strokeStyle = col || (sel ? '#ffe9a0' : 'rgba(255,240,200,0.6)'); g.lineWidth = (sel ? 2.2 : 1.4) / this.cam.z;
    g.setLineDash(sel ? [] : [5 / this.cam.z, 4 / this.cam.z]);
    g.strokeRect(-fp.dep + 0.5, -fp.w / 2, fp.dep, fp.w);
    g.setLineDash([]);
    // facing tick
    g.beginPath(); g.moveTo(0.8, -fp.w / 4); g.lineTo(2.2, 0); g.lineTo(0.8, fp.w / 4); g.stroke();
    g.restore();
    // ranged units: show reach
    const T = TYPES[st.units[uid].ti];
    if (sel && T.ranged && T.ranged.range > 20) {
      g.strokeStyle = 'rgba(255,233,160,0.35)'; g.lineWidth = 1.2 / this.cam.z; g.setLineDash([6 / this.cam.z, 6 / this.cam.z]);
      g.beginPath(); g.arc(cur.un[o + 6], cur.un[o + 7], T.ranged.range, 0, 7); g.stroke(); g.setLineDash([]);
    }
  }

  private drawPlans(cur: Snap, vis: (u: number) => boolean) {
    const g = this.g, st = this.st!, z = this.cam.z;
    for (const u of st.units) {
      const o = u.id * UN;
      const state = cur.un[o + 3];
      if (state >= D.U_ROUTING || cur.un[o + 18] === 0) continue;
      if (!vis(u.id)) continue;
      if (this.opts.view >= 0 && u.side !== this.opts.view) continue;
      const selected = u.id === this.selUnit || u.id === this.hoverUnit;
      const kind = cur.un[o + 12], tgt = cur.un[o + 15];
      const mx = cur.un[o + 6], my = cur.un[o + 7];
      let tx = -1, ty = -1;
      if ((kind === 2 || kind === 3 || kind === 5) && tgt >= 0) { tx = cur.un[tgt * UN + 6]; ty = cur.un[tgt * UN + 7]; }
      else if (cur.un[o + 13] >= 0) { tx = cur.un[o + 13]; ty = cur.un[o + 14]; }
      if (tx < 0) continue;
      const d = Math.hypot(tx - mx, ty - my); if (d < 6) continue;
      const col = this.rgb(u.side);
      g.strokeStyle = `rgba(${col},${selected ? 0.95 : 0.55})`; g.lineWidth = (selected ? 2.4 : 1.4) / z;
      if (kind === 2 || kind === 5) g.setLineDash([]); else g.setLineDash([6 / z, 5 / z]);
      const ex = tx - (tx - mx) / d * 4, ey = ty - (ty - my) / d * 4;
      g.beginPath(); g.moveTo(mx, my); g.lineTo(ex, ey); g.stroke(); g.setLineDash([]);
      arrowHead(g, mx, my, ex, ey, (selected ? 11 : 8) / z);
    }
  }

  private drawLabels(cur: Snap, vis: (u: number) => boolean) {
    const g = this.g, st = this.st!, z = this.cam.z;
    const far = z < 9;
    g.save();
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.font = '600 11px "Alegreya Sans", system-ui, sans-serif'; g.textBaseline = 'middle';
    const placed: number[] = [];
    const prio = (u: { id: number; initial: number }) => (u.id === this.selUnit ? 1e6 : 0) + (u.id === this.hoverUnit ? 5e5 : 0) + u.initial;
    const order = st.units.slice().sort((p, q) => prio(q) - prio(p));
    for (const u of order) {
      const o = u.id * UN, state = cur.un[o + 3];
      if (state === D.U_GONE || cur.un[o + 18] === 0) continue;
      if (!vis(u.id)) continue;
      const show = far || u.id === this.selUnit || u.id === this.hoverUnit;
      if (!show) continue;
      const T = TYPES[u.ti];
      const p = this.toScreen(cur.un[o + 6], cur.un[o + 7]);
      const yOff = Math.max(14, (cur.un[o + 9] * T.rowGap) * z * 0.5 + 12);
      const broken = state === D.U_ROUTING || state === D.U_SHATTERED;
      const fm = cur.un[o + 20], fl = cur.un[o + 21];
      const tag = broken ? '' : T.gun ? ((fl & 3) ? ' · limbered' : '') : T.forms ? (fm === D.F_SQUARE ? ' · square' : fm === D.F_COLUMN ? ' · column' : (fl & 4) ? ' · lying down' : '') : '';
      const label = (broken ? (state === D.U_SHATTERED ? 'Shattered: ' : 'Routing: ') : '') + shortUnit(u.name) + tag;
      const tw = g.measureText(label).width;
      const w = tw + 22, h = 18, x = p.x - w / 2, y = p.y - yOff - h;
      let clash = false;
      for (let k = 0; k < placed.length; k += 4) if (x < placed[k + 2] + 3 && x + w + 3 > placed[k] && y < placed[k + 3] + 2 && y + h + 2 > placed[k + 1]) { clash = true; break; }
      if (clash && u.id !== this.selUnit && u.id !== this.hoverUnit) continue;
      placed.push(x, y, x + w, y + h);
      g.fillStyle = broken ? 'rgba(60,56,50,0.88)' : `rgba(${this.rgb(u.side, false)},0.92)`;
      roundRect(g, x, y, w, h, 4); g.fill();
      if (u.id === this.selUnit) { g.strokeStyle = '#ffe9a0'; g.lineWidth = 1.5; roundRect(g, x, y, w, h, 4); g.stroke(); }
      // class glyph
      g.fillStyle = '#f3e9cc';
      glyph(g, T.cls, x + 9, y + h / 2);
      g.fillText(label, x + 17, y + h / 2 + 0.5);
      // strength bar
      const sw = w - 6, str = cur.un[o + 4];
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x + 3, y + h - 3, sw, 2);
      g.fillStyle = str > 0.6 ? '#cfe3a0' : str > 0.35 ? '#f0c060' : '#f07050'; g.fillRect(x + 3, y + h - 3, sw * str, 2);
      if (cur.un[o + 16] > 0) { g.fillStyle = '#f3e9cc'; g.fillRect(x + w - 2, y - 4, 8, 6); g.strokeStyle = '#5a4a30'; g.lineWidth = 1; g.strokeRect(x + w - 2, y - 4, 8, 6); g.beginPath(); g.moveTo(x + w - 2, y - 4); g.lineTo(x + w + 2, y - 1); g.lineTo(x + w + 6, y - 4); g.stroke(); }
    }
    g.restore();
  }

  private drawGhosts(cur: Snap, view: number) {
    const g = this.g, st = this.st!, b = cur.bel[view], z = this.cam.z;
    g.save(); g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.font = '600 10px "Alegreya Sans", system-ui, sans-serif'; g.textBaseline = 'middle';
    for (let k = 0; k < b.length; k += 7) {
      const id = b[k]; const o = id * UN;
      if (cur.un[o + 10 + view] > 0) continue;              // seen right now: drawn for real
      if (cur.un[o + 3] === D.U_GONE) continue;
      const p = this.toScreen(b[k + 1], b[k + 2]);
      const age = cur.t - b[k + 4];
      const u = st.units[id];
      g.strokeStyle = `rgba(${this.rgb(u.side)},0.8)`; g.lineWidth = 1.5; g.setLineDash([4, 3]);
      const r = Math.max(10, 9 * z * 0.6);
      g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(20,16,12,0.75)';
      const txt = `${shortUnit(u.name)} · seen ${fmtAge(age)} ago`;
      const tw = g.measureText(txt).width;
      roundRect(g, p.x - tw / 2 - 5, p.y + r + 3, tw + 10, 15, 3); g.fill();
      g.fillStyle = '#e8dcc0'; g.fillText(txt, p.x - tw / 2, p.y + r + 11);
    }
    g.restore();
  }

  private drawThreat(thr: Float32Array) {
    const g = this.g; let mx = 1;
    for (let k = 0; k < thr.length; k++) if (thr[k] > mx) mx = thr[k];
    for (let y = 0; y < 20; y++) for (let x = 0; x < 30; x++) {
      const v = thr[y * 30 + x] / mx; if (v < 0.04) continue;
      g.fillStyle = `rgba(230,60,30,${Math.min(0.45, v * 0.5)})`; g.fillRect(x * 16, y * 16, 16, 16);
    }
  }

  // field guns: recoil when fired, limbered behind a team of horses, or knocked over by a ball
  private drawGuns(cur: Snap, vis: (u: number) => boolean) {
    const g = this.g, st = this.st!, gu = cur.gu, z = this.cam.z; if (!gu || !gu.length) return;
    const sc = 1 / PX;
    for (let k = 0; k < gu.length; k += GU) {
      const uid = gu[k]; if (!vis(uid)) continue;
      const o = uid * UN, fl = cur.un[o + 21], side = st.units[uid].side, cult = st.cultures[side];
      if (cur.un[o + 3] === D.U_GONE) continue;
      const x = gu[k + 1], y = gu[k + 2], since = gu[k + 4], ok = gu[k + 5] > 0;
      const limbered = (fl & 1) > 0 && ok;
      let f = limbered ? cur.un[o + 2] + Math.PI : gu[k + 3];
      if (!limbered && since > 3 && cur.un[o + 22] < 0) f = cur.un[o + 2];
      const rec = !limbered && since < 0.6 ? 0.8 * (1 - since / 0.6) : 0;
      if (z < 2.2) { g.fillStyle = this.culture(side).dark; g.fillRect(x - 1.5, y - 1, 3, 2); continue; }
      const s = gunSprite(cult, !ok ? 'wrecked' : limbered ? 'limbered' : 'ready');
      g.save(); g.translate(x - Math.cos(f) * rec, y - Math.sin(f) * rec); g.rotate(f);
      g.drawImage(s, -s.width / 2 * sc, -s.height / 2 * sc, s.width * sc, s.height * sc);
      if (limbered) {
        // the team: three pairs of horses ahead of the limber, with drivers on the near side
        for (let p = 0; p < 3; p++) for (const sy of [-0.55, 0.55]) {
          const hx = -4.6 - p * 2.3;
          g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(hx + 0.08, sy + 0.08, 0.95, 0.32, 0, 0, 7); g.fill();
          g.fillStyle = p % 2 ? '#5e3a22' : '#6a4426'; g.beginPath(); g.ellipse(hx, sy, 0.9, 0.3, 0, 0, 7); g.fill();
          g.beginPath(); g.ellipse(hx - 0.95, sy, 0.3, 0.14, 0, 0, 7); g.fill();
          if (sy < 0) { g.fillStyle = this.culture(side).color; g.beginPath(); g.arc(hx + 0.05, sy, 0.17, 0, 7); g.fill(); }
        }
      }
      g.restore();
    }
  }

  // a round shot: it flies in a low arc to its first graze, then skips along the ground
  private drawBall(x0: number, y0: number, x1: number, y1: number, fr: number, graze: number) {
    const g = this.g, L = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / L, uy = (y1 - y0) / L, s = fr * L;
    let h: number;
    if (s < graze) { const q = s / graze; h = 4 * Math.min(6, graze * 0.025) * q * (1 - q); }
    else { const t = ((s - graze) % 26) / 26; h = 4 * 0.9 * t * (1 - t) * Math.max(0.2, 1 - (s - graze) / 150); }
    const x = x0 + ux * s, y = y0 + uy * s;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(x, y, 0.28, 0.2, 0, 0, 7); g.fill();
    const hy = y - h * 0.6;
    g.strokeStyle = 'rgba(40,36,32,0.35)'; g.lineWidth = 0.22; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x - ux * 3, hy - uy * 3); g.lineTo(x, hy); g.stroke();
    g.fillStyle = '#1d1b1a'; g.beginPath(); g.arc(x, hy, 0.2, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(x - 0.06, hy - 0.06, 0.07, 0, 7); g.fill();
  }

  // ---------------- picking ----------------
  pick(sx: number, sy: number): { agent: number; unit: number } {
    const cur = this.cur, st = this.st; if (!cur || !st) return { agent: -1, unit: -1 };
    const p = this.toWorld(sx, sy);
    const view = this.opts.view;
    let best = -1, bd = Math.max(1.0, 10 / this.cam.z) ** 2;
    for (let i = 0; i < st.agents.n; i++) {
      const o = i * AG; if (cur.ag[o + 5] >= D.A_DEAD) continue;
      const uid = st.agents.unit[i];
      if (view >= 0 && st.units[uid].side !== view && !(cur.un[uid * UN + 10 + view] > 0)) continue;
      const d = (cur.ag[o] - p.x) ** 2 + (cur.ag[o + 1] - p.y) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    if (best >= 0) return { agent: best, unit: st.agents.unit[best] };
    // inside a formation footprint?
    for (const u of st.units) {
      const o = u.id * UN; if (cur.un[o + 3] >= D.U_ROUTING || cur.un[o + 18] === 0) continue;
      if (view >= 0 && u.side !== view && !(cur.un[u.id * UN + 10 + view] > 0)) continue;
      const fp = this.footprint(cur, u.id);
      const dx = p.x - fp.cx, dy = p.y - fp.cy, c = Math.cos(-fp.f), s = Math.sin(-fp.f);
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (lx < 2 && lx > -fp.dep - 1 && Math.abs(ly) < fp.w / 2 + 1) return { agent: -1, unit: u.id };
    }
    return { agent: -1, unit: -1 };
  }
}

function path(g: CanvasRenderingContext2D, pts: { x: number; y: number }[]) { g.beginPath(); pts.forEach((p, k) => k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); }
function stone(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(x + r * 0.25, y + r * 0.3, r, r * 0.75, 0, 0, 7); g.fill();
  g.fillStyle = '#8d8b80'; g.beginPath(); g.ellipse(x, y, r, r * 0.75, 0, 0, 7); g.fill();
  g.fillStyle = 'rgba(230,228,215,0.4)'; g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.25, r * 0.4, r * 0.3, 0, 0, 7); g.fill();
}
function tuft(g: CanvasRenderingContext2D, x: number, y: number, rnd: () => number) {
  g.strokeStyle = '#5c6a34'; g.lineWidth = 0.12; g.beginPath();
  for (let k = 0; k < 5; k++) { g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 0.9, y + (rnd() - 0.5) * 0.9); }
  g.stroke();
}
function arrowHead(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, s: number) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - Math.cos(a - 0.45) * s, y1 - Math.sin(a - 0.45) * s);
  g.moveTo(x1, y1); g.lineTo(x1 - Math.cos(a + 0.45) * s, y1 - Math.sin(a + 0.45) * s); g.stroke();
}
function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function glyph(g: CanvasRenderingContext2D, cls: string, x: number, y: number) {
  g.save(); g.strokeStyle = '#f3e9cc'; g.fillStyle = '#f3e9cc'; g.lineWidth = 1.3;
  g.beginPath();
  if (cls === 'cav' || cls === 'cmd') { g.moveTo(x - 4, y + 3); g.lineTo(x + 4, y - 3); g.stroke(); }
  else if (cls === 'pike' || cls === 'spear') { g.moveTo(x, y - 5); g.lineTo(x, y + 5); g.moveTo(x - 2, y - 3); g.lineTo(x, y - 5); g.lineTo(x + 2, y - 3); g.stroke(); }
  else if (cls === 'archer') { g.arc(x - 1, y, 4, -1.2, 1.2); g.stroke(); }
  else if (cls === 'skirm' || cls === 'light') { g.moveTo(x - 4, y + 2); g.lineTo(x + 4, y - 2); g.stroke(); }
  else if (cls === 'line') { g.rect(x - 4, y - 3, 8, 6); g.moveTo(x - 4, y - 3); g.lineTo(x + 4, y + 3); g.moveTo(x + 4, y - 3); g.lineTo(x - 4, y + 3); g.stroke(); }
  else if (cls === 'art') { g.rect(x - 4, y - 3, 8, 6); g.stroke(); g.beginPath(); g.arc(x, y, 1.4, 0, 7); g.fill(); }
  else { g.rect(x - 3, y - 4, 6, 8); g.stroke(); }
  g.restore();
}
export function shortUnit(n: string) { return n.replace('Thracian ', '').replace('Companions, royal ile', 'Royal Companions').replace('Companions, second ile', 'Companions II').replace('Allied horse, left', 'Allied horse'); }
export function fmtAge(s: number) { return s < 60 ? `${Math.round(s)}s` : `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`; }
function makeGrain(g: CanvasRenderingContext2D): CanvasPattern {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!, img = x.createImageData(128, 128), d = img.data;
  const r = mulberry(7);
  for (let k = 0; k < d.length; k += 4) { const v = r(); const dark = v < 0.5; d[k] = d[k + 1] = d[k + 2] = dark ? 0 : 255; d[k + 3] = Math.floor(Math.abs(v - 0.5) * 2 * 34); }
  x.putImageData(img, 0, 0);
  // a few longer fibres
  x.lineWidth = 0.6;
  for (let k = 0; k < 90; k++) { const px = r() * 128, py = r() * 128, a = r() * 6.28; x.strokeStyle = r() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,230,0.1)'; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * 5, py + Math.sin(a) * 5); x.stroke(); }
  const p = g.createPattern(c, 'repeat')!;
  p.setTransform(new DOMMatrix().scale(1 / 24));
  return p;
}
// a soft round cloud of powder smoke, drawn once and stamped for every puff
function makePuff(): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, gr = x.createRadialGradient(28, 28, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(244,241,232,0.95)'); gr.addColorStop(0.45, 'rgba(236,232,222,0.6)'); gr.addColorStop(1, 'rgba(230,226,216,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  return c;
}
function mulberry(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
